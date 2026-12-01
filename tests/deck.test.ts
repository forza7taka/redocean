import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Agent } from '@atproto/api'
import {
  columnFetcher,
  DECK_MAX_COLUMNS,
  DECK_TYPES,
  deckTypeEnabled,
  mediaSourceKind,
  DECK_MAX_QUERY,
  defaultColumns,
  moveColumn,
  normalizeActor,
  normalizeQuery,
  sameColumn,
  sanitizeColumn,
  sanitizeColumns,
} from '@/lib/deck'
import type { DeckColumn } from '@/lib/deck'
import { isPostReason, notificationIcon, urisToHydrate, visibleNotifications } from '@/lib/notificationItems'
import { buildSyncedSettings } from '@/lib/settingsSync'
import { useSettingsStore } from '@/stores/settings'

const FEED = 'at://did:plc:abc/app.bsky.feed.generator/whats-hot'
const LIST = 'at://did:plc:abc/app.bsky.graph.list/3kabc'

describe('デッキの列の検証', () => {
  it('種類ごとに必要な値がそろった列だけを受け付ける', () => {
    expect(sanitizeColumn({ id: 'a', type: 'timeline', width: 'wide' })).toEqual({ id: 'a', type: 'timeline', width: 'wide' })
    expect(sanitizeColumn({ id: 'b', type: 'notifications' })).toEqual({ id: 'b', type: 'notifications', width: 'medium' })
    expect(sanitizeColumn({ id: 'c', type: 'feed', uri: FEED })?.uri).toBe(FEED)
    expect(sanitizeColumn({ id: 'c', type: 'feed', uri: LIST })).toBeNull()
    expect(sanitizeColumn({ id: 'd', type: 'list', uri: LIST })?.uri).toBe(LIST)
    expect(sanitizeColumn({ id: 'd', type: 'list', uri: 'https://example.com' })).toBeNull()
    expect(sanitizeColumn({ id: 'e', type: 'author', actor: '@Alice.bsky.social' })?.actor).toBe('alice.bsky.social')
    expect(sanitizeColumn({ id: 'e', type: 'author', actor: 'not a handle' })).toBeNull()
    expect(sanitizeColumn({ id: 'f', type: 'search', query: ' bluesky ', sort: 'top' })).toEqual({
      id: 'f',
      type: 'search',
      width: 'medium',
      query: 'bluesky',
      sort: 'top',
    })
    expect(sanitizeColumn({ id: 'f', type: 'search', query: 'x', sort: 'weird' })?.sort).toBe('latest')
    expect(sanitizeColumn({ id: 'f', type: 'search', query: '   ' })).toBeNull()
  })

  it('知らない種類・型の違う値・壊れた値は無視する', () => {
    expect(sanitizeColumn(null)).toBeNull()
    expect(sanitizeColumn('timeline')).toBeNull()
    expect(sanitizeColumn({ type: 'bogus' })).toBeNull()
    expect(sanitizeColumn({ type: 'timeline', width: 9999 })?.width).toBe('medium')
    // 不正な ID は作り直す
    const col = sanitizeColumn({ id: '<script>', type: 'timeline' })
    expect(col?.id).toMatch(/^[a-z0-9]+$/)
    expect(sanitizeColumns('x')).toEqual([])
  })

  it('一覧は上限までにし、重複した ID は振り直す', () => {
    const many = Array.from({ length: DECK_MAX_COLUMNS + 5 }, (_, i) => ({ id: `c${i}`, type: 'timeline' }))
    expect(sanitizeColumns(many)).toHaveLength(DECK_MAX_COLUMNS)
    const dup = sanitizeColumns([{ id: 'same', type: 'timeline' }, { id: 'same', type: 'notifications' }, { type: 'bogus' }])
    expect(dup).toHaveLength(2)
    expect(dup[0]!.id).toBe('same')
    expect(dup[1]!.id).not.toBe('same')
  })

  it('ハンドル・検索語を整える', () => {
    expect(normalizeActor(' @Bob.Example.COM ')).toBe('bob.example.com')
    expect(normalizeActor('did:plc:Abc123')).toBe('did:plc:Abc123')
    expect(normalizeActor('bob')).toBeNull()
    expect(normalizeActor('')).toBeNull()
    expect(normalizeQuery('  a b ')).toBe('a b')
    expect(normalizeQuery('x'.repeat(DECK_MAX_QUERY + 1))).toBeNull()
  })

  it('列を左右に動かす (端では動かない)', () => {
    const cols: DeckColumn[] = ['a', 'b', 'c'].map((id) => ({ id, type: 'timeline', width: 'medium' }))
    expect(moveColumn(cols, 'b', -1).map((c) => c.id)).toEqual(['b', 'a', 'c'])
    expect(moveColumn(cols, 'b', 1).map((c) => c.id)).toEqual(['a', 'c', 'b'])
    expect(moveColumn(cols, 'a', -1).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(moveColumn(cols, 'c', 1).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(moveColumn(cols, 'zzz', 1).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    // 元の配列は変えない
    expect(cols.map((c) => c.id)).toEqual(['a', 'b', 'c'])
  })

  it('同じ内容の列を見分ける (幅と ID は問わない)', () => {
    const a: DeckColumn = { id: '1', type: 'search', width: 'wide', query: 'q', sort: 'latest' }
    expect(sameColumn(a, { ...a, id: '2', width: 'narrow' })).toBe(true)
    expect(sameColumn(a, { ...a, sort: 'top' })).toBe(false)
  })

  it('初めて開いたときは Following と通知の 2 列', () => {
    const cols = defaultColumns()
    expect(cols.map((c) => c.type)).toEqual(['timeline', 'notifications'])
    expect(sanitizeColumns(cols)).toEqual(cols)
  })
})

describe('デッキの列の取得', () => {
  it('種類ごとに公式 SDK の API を呼ぶ', async () => {
    const page = { data: { feed: [], cursor: 'next' } }
    const agent = {
      getTimeline: vi.fn().mockResolvedValue(page),
      getAuthorFeed: vi.fn().mockResolvedValue(page),
      app: {
        bsky: {
          feed: {
            getFeed: vi.fn().mockResolvedValue(page),
            getListFeed: vi.fn().mockResolvedValue(page),
            searchPosts: vi.fn().mockResolvedValue({ data: { posts: [{ uri: 'at://p' }], cursor: undefined } }),
          },
        },
      },
    }
    const a = agent as unknown as Agent
    const base = { id: 'x', width: 'medium' as const }
    expect(await columnFetcher(a, { ...base, type: 'timeline' })('c1')).toEqual({ items: [], cursor: 'next' })
    expect(agent.getTimeline).toHaveBeenCalledWith({ cursor: 'c1', limit: 30 })
    await columnFetcher(a, { ...base, type: 'feed', uri: FEED })()
    expect(agent.app.bsky.feed.getFeed).toHaveBeenCalledWith({ cursor: undefined, limit: 30, feed: FEED })
    await columnFetcher(a, { ...base, type: 'list', uri: LIST })()
    expect(agent.app.bsky.feed.getListFeed).toHaveBeenCalledWith({ cursor: undefined, limit: 30, list: LIST })
    await columnFetcher(a, { ...base, type: 'author', actor: 'alice.bsky.social' })()
    expect(agent.getAuthorFeed).toHaveBeenCalledWith({
      cursor: undefined,
      limit: 30,
      actor: 'alice.bsky.social',
      filter: 'posts_and_author_threads',
    })
    const res = await columnFetcher(a, { ...base, type: 'search', query: 'q', sort: 'top' })()
    expect(agent.app.bsky.feed.searchPosts).toHaveBeenCalledWith({ cursor: undefined, limit: 30, q: 'q', sort: 'top' })
    expect(res.items).toEqual([{ post: { uri: 'at://p' } }])
  })
})

describe('デッキの列の種類を増やす (#165)', () => {
  it('いいね・ブックマーク・チャットは値なしで受け付ける', () => {
    for (const type of ['likes', 'bookmarks', 'chat'] as const) {
      expect(sanitizeColumn({ id: 'a', type, uri: FEED, actor: 'x.bsky.social' })).toEqual({ id: 'a', type, width: 'medium' })
    }
  })

  it('画像だけの列は、元が Following・フィード / リスト・ユーザーのどれか 1 つ', () => {
    expect(sanitizeColumn({ id: 'm', type: 'media' })).toEqual({ id: 'm', type: 'media', width: 'medium' })
    expect(sanitizeColumn({ id: 'm', type: 'media', uri: FEED })?.uri).toBe(FEED)
    expect(sanitizeColumn({ id: 'm', type: 'media', uri: LIST })?.uri).toBe(LIST)
    expect(sanitizeColumn({ id: 'm', type: 'media', actor: '@Alice.bsky.social' })?.actor).toBe('alice.bsky.social')
    // 壊れた値・両方の指定は捨てる (Following の列に化けさせない)
    expect(sanitizeColumn({ id: 'm', type: 'media', uri: 'https://example.com' })).toBeNull()
    expect(sanitizeColumn({ id: 'm', type: 'media', actor: 'not a handle' })).toBeNull()
    expect(sanitizeColumn({ id: 'm', type: 'media', uri: FEED, actor: 'alice.bsky.social' })).toBeNull()
  })

  it('画像だけの列の元を見分ける', () => {
    const base = { id: 'm', type: 'media' as const, width: 'medium' as const }
    expect(mediaSourceKind(base)).toBe('timeline')
    expect(mediaSourceKind({ ...base, uri: FEED })).toBe('feed')
    expect(mediaSourceKind({ ...base, uri: LIST })).toBe('list')
    expect(mediaSourceKind({ ...base, actor: 'a.bsky.social' })).toBe('author')
    // 元の違う画像だけの列は別の列
    expect(sameColumn({ ...base, uri: FEED }, { ...base, id: 'n' })).toBe(false)
    expect(sameColumn({ ...base, uri: FEED }, { ...base, id: 'n', uri: FEED, width: 'wide' })).toBe(true)
  })

  it('ブックマーク・チャットの列は、それぞれの機能がオフなら使えない', () => {
    const on = { bookmarks: true, chat: true }
    expect(deckTypeEnabled('bookmarks', on)).toBe(true)
    expect(deckTypeEnabled('chat', on)).toBe(true)
    expect(deckTypeEnabled('bookmarks', { ...on, bookmarks: false })).toBe(false)
    expect(deckTypeEnabled('chat', { ...on, chat: false })).toBe(false)
    expect(deckTypeEnabled('likes', { bookmarks: false, chat: false })).toBe(true)
    expect(deckTypeEnabled('media', { bookmarks: false, chat: false })).toBe(true)
    // 列の型にない種類が保存されていても、検証で落とす
    expect(DECK_TYPES).toContain('media')
  })

  it('いいね・ブックマーク・画像だけの列は公式 SDK の API を呼ぶ', async () => {
    const page = { data: { feed: [{ post: { uri: 'at://l' } }], cursor: 'n' } }
    const agent = {
      assertDid: 'did:plc:me',
      getTimeline: vi.fn().mockResolvedValue(page),
      getAuthorFeed: vi.fn().mockResolvedValue(page),
      app: {
        bsky: {
          feed: {
            getActorLikes: vi.fn().mockResolvedValue(page),
            getFeed: vi.fn().mockResolvedValue(page),
            getListFeed: vi.fn().mockResolvedValue(page),
          },
          bookmark: {
            getBookmarks: vi.fn().mockResolvedValue({
              data: {
                bookmarks: [
                  {
                    subject: {},
                    item: { $type: 'app.bsky.feed.defs#postView', uri: 'at://b1', cid: 'c', author: {}, record: {}, indexedAt: '' },
                  },
                  { subject: {}, item: { $type: 'app.bsky.feed.defs#notFoundPost', uri: 'at://gone', notFound: true } },
                ],
                cursor: undefined,
              },
            }),
          },
        },
      },
    }
    const a = agent as unknown as Agent
    const base = { id: 'x', width: 'medium' as const }
    await columnFetcher(a, { ...base, type: 'likes' })('c1')
    expect(agent.app.bsky.feed.getActorLikes).toHaveBeenCalledWith({ cursor: 'c1', limit: 30, actor: 'did:plc:me' })
    const bm = await columnFetcher(a, { ...base, type: 'bookmarks' })()
    expect(agent.app.bsky.bookmark.getBookmarks).toHaveBeenCalledWith({ cursor: undefined, limit: 30 })
    // 削除済みの投稿は出さない
    expect(bm.items.map((i) => i.post.uri)).toEqual(['at://b1'])
    await columnFetcher(a, { ...base, type: 'media' })()
    expect(agent.getTimeline).toHaveBeenCalledWith({ cursor: undefined, limit: 30 })
    await columnFetcher(a, { ...base, type: 'media', uri: LIST })()
    expect(agent.app.bsky.feed.getListFeed).toHaveBeenCalledWith({ cursor: undefined, limit: 30, list: LIST })
    await columnFetcher(a, { ...base, type: 'media', uri: FEED })()
    expect(agent.app.bsky.feed.getFeed).toHaveBeenCalledWith({ cursor: undefined, limit: 30, feed: FEED })
    await columnFetcher(a, { ...base, type: 'media', actor: 'alice.bsky.social' })()
    expect(agent.getAuthorFeed).toHaveBeenCalledWith({
      cursor: undefined,
      limit: 30,
      actor: 'alice.bsky.social',
      filter: 'posts_with_media',
    })
  })
})

describe('デッキの設定の保存', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('列の設定 (検索語・ユーザー) は公開される同期レコードに含めない', () => {
    const settings = useSettingsStore()
    settings.deck['did:plc:me'] = [{ id: 'a', type: 'search', width: 'medium', query: 'secret-topic', sort: 'latest' }]
    const data = JSON.stringify(buildSyncedSettings('did:plc:me'))
    expect(data).not.toContain('secret-topic')
    expect(data).toContain('"deck":true')
  })
})

describe('通知の列の判定', () => {
  it('投稿を取得する URI を集める (取得済みは除く)', () => {
    const author = {}
    const list = [
      { uri: 'at://a/app.bsky.feed.post/1', reason: 'reply', author },
      { uri: 'at://b/app.bsky.feed.like/1', reason: 'like', reasonSubject: 'at://me/app.bsky.feed.post/9', author },
      { uri: 'at://c/app.bsky.graph.follow/1', reason: 'follow', reasonSubject: 'did:plc:me', author },
      { uri: 'at://d/app.bsky.feed.post/2', reason: 'mention', author },
    ]
    expect(urisToHydrate(list, (u) => u === 'at://d/app.bsky.feed.post/2')).toEqual([
      'at://a/app.bsky.feed.post/1',
      'at://me/app.bsky.feed.post/9',
    ])
    expect(isPostReason('quote')).toBe(true)
    expect(isPostReason('like')).toBe(false)
    expect(notificationIcon('unknown-reason')).toBe('mdi-bell-outline')
  })

  it('ミュート・ブロック中のユーザーからの通知は表示しない', () => {
    const list = [
      { uri: '1', reason: 'like', author: { viewer: { muted: true } } },
      { uri: '2', reason: 'like', author: { viewer: { blocking: 'at://x' } } },
      { uri: '3', reason: 'like', author: {} },
    ]
    expect(visibleNotifications(list).map((n) => n.uri)).toEqual(['3'])
  })
})
