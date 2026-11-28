import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Agent } from '@atproto/api'
import {
  columnFetcher,
  DECK_MAX_COLUMNS,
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
    expect(sanitizeColumn({ type: 'chat' })).toBeNull()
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
