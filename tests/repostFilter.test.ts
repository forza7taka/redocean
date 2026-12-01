import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { BskyPreferences } from '@atproto/api'
import {
  applyStoredHiddenReposters,
  feedViewKey,
  hiddenReposterDids,
  hiddenRepostersOf,
  HOME_FEED_VIEW_KEY,
  isHiddenRepostItem,
  isQuotePost,
  isRepostHidden,
  MAX_HIDDEN_REPOSTERS,
  repostQuotePrefsOf,
  setFeedViewHidden,
  setRepostsHidden,
  viewPrefsForFeed,
  withFeedViewPref,
} from '@/lib/repostFilter'
import { buildSyncedSettings } from '@/lib/settingsSync'
import { useSettingsStore } from '@/stores/settings'
import { HIDDEN_REPOSTERS_KEY, migrateLegacyHiddenReposters, useHiddenRepostersStore } from '@/stores/hiddenReposters'
import { useBskyStore } from '@/stores/bsky'
import type { FeedViewPost } from '@/types'

const ME = 'did:plc:me'
const ALICE = 'did:plc:alice'
const BOB = 'did:plc:bob'
const FEED = 'at://did:plc:x/app.bsky.feed.generator/cats'
const LIST = 'at://did:plc:x/app.bsky.graph.list/abc'

function item(author: string, repostBy?: string, embedType?: string): FeedViewPost {
  return {
    post: {
      uri: `at://${author}/app.bsky.feed.post/1`,
      cid: 'c',
      author: { did: author, handle: `${author}.test` },
      record: {},
      indexedAt: '',
      ...(embedType ? { embed: { $type: embedType } } : {}),
    },
    ...(repostBy ? { reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: { did: repostBy, handle: 'x' }, indexedAt: '' } } : {}),
  } as unknown as FeedViewPost
}

function prefs(feedViewPrefs: BskyPreferences['feedViewPrefs'] = {}): BskyPreferences {
  return { feedViewPrefs } as unknown as BskyPreferences
}

describe('リポスト・引用を隠す (#104)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('feedViewPref のキー: Following は home、カスタムフィード・リストは AT-URI', () => {
    expect(feedViewKey({ type: 'timeline', value: 'following' })).toBe(HOME_FEED_VIEW_KEY)
    expect(feedViewKey({ type: 'feed', value: FEED })).toBe(FEED)
    expect(feedViewKey({ type: 'list', value: LIST })).toBe(LIST)
    expect(feedViewKey({ type: 'feed', value: 'not-a-uri' })).toBeNull()
    expect(feedViewKey({ type: 'list', value: FEED })).toBe(FEED)
    expect(feedViewKey({ type: 'search', value: 'q' } as never)).toBeNull()
  })

  it('リスト・カスタムフィードはリポストと引用の設定だけを使う (返信の設定は当てはめない)', () => {
    const p = prefs({
      [FEED]: { hideReplies: true, hideRepliesByUnfollowed: true, hideRepliesByLikeCount: 0, hideReposts: true, hideQuotePosts: false },
      [LIST]: { hideReplies: true, hideRepliesByUnfollowed: true, hideRepliesByLikeCount: 0, hideReposts: false, hideQuotePosts: false },
    })
    expect(repostQuotePrefsOf(p, FEED)).toEqual({ hideReposts: true, hideQuotePosts: false })
    expect(repostQuotePrefsOf(p, LIST)).toBeNull()
    expect(repostQuotePrefsOf(p, 'at://other')).toBeNull()
    expect(repostQuotePrefsOf(p, HOME_FEED_VIEW_KEY)).toBeNull()
    expect(repostQuotePrefsOf(null, FEED)).toBeNull()
  })

  it('機能をオフにすると、リスト・カスタムフィードの設定は使わない (Following は従来どおり)', () => {
    const bsky = useBskyStore()
    bsky.prefs = prefs({
      home: { hideReplies: false, hideRepliesByUnfollowed: true, hideRepliesByLikeCount: 0, hideReposts: true, hideQuotePosts: false },
      [FEED]: { hideReplies: false, hideRepliesByUnfollowed: true, hideRepliesByLikeCount: 0, hideReposts: true, hideQuotePosts: true },
    })
    expect(viewPrefsForFeed({ type: 'feed', value: FEED })).toEqual({ hideReposts: true, hideQuotePosts: true })
    useSettingsStore().features.repostFilter = false
    expect(viewPrefsForFeed({ type: 'feed', value: FEED })).toBeNull()
    expect(viewPrefsForFeed({ type: 'timeline', value: 'following' })?.hideReposts).toBe(true)
  })

  it('引用の判定 (画像付きの引用も含む)', () => {
    expect(isQuotePost(item(ALICE, undefined, 'app.bsky.embed.record#view').post)).toBe(true)
    expect(isQuotePost(item(ALICE, undefined, 'app.bsky.embed.recordWithMedia#view').post)).toBe(true)
    expect(isQuotePost(item(ALICE, undefined, 'app.bsky.embed.images#view').post)).toBe(false)
    expect(isQuotePost(item(ALICE).post)).toBe(false)
  })

  it('人ごと: その人のリポストだけを隠し、本人の投稿・引用は隠さない', () => {
    const dids = new Set([ALICE])
    expect(isHiddenRepostItem(item(BOB, ALICE), dids, ME)).toBe(true)
    expect(isHiddenRepostItem(item(ALICE), dids, ME)).toBe(false)
    expect(isHiddenRepostItem(item(ALICE, undefined, 'app.bsky.embed.record#view'), dids, ME)).toBe(false)
    expect(isHiddenRepostItem(item(BOB, BOB), dids, ME)).toBe(false)
    expect(isHiddenRepostItem(item(BOB, ALICE), new Set(), ME)).toBe(false)
  })

  it('自分のリポスト・自分の投稿のリポストは隠さない', () => {
    const dids = new Set([ALICE, ME])
    expect(isHiddenRepostItem(item(BOB, ME), dids, ME)).toBe(false)
    expect(isHiddenRepostItem(item(ME, ALICE), dids, ME)).toBe(false)
  })

  it('おかしな reason でも落ちない', () => {
    const odd = { ...item(BOB), reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: { did: 42 } } } as unknown as FeedViewPost
    expect(isHiddenRepostItem(odd, new Set([ALICE]), ME)).toBe(false)
    const pin = { ...item(BOB), reason: { $type: 'app.bsky.feed.defs#reasonPin' } } as unknown as FeedViewPost
    expect(isHiddenRepostItem(pin, new Set([ALICE]), ME)).toBe(false)
  })

  it('アカウントごとに端末へ保存し、自分は登録できない', () => {
    expect(setRepostsHidden(ME, { did: ALICE, handle: 'alice.test', displayName: 'Alice' }, true)).toBe('ok')
    expect(isRepostHidden(ME, ALICE)).toBe(true)
    expect(isRepostHidden('did:plc:other', ALICE)).toBe(false)
    expect(hiddenRepostersOf(ME)[0]).toEqual({ did: ALICE, handle: 'alice.test', displayName: 'Alice' })
    expect(setRepostsHidden(ME, { did: ME, handle: 'me.test' }, true)).toBe('self')
    expect(isRepostHidden(ME, ME)).toBe(false)
    // 2 回目は重複させない
    setRepostsHidden(ME, { did: ALICE, handle: 'alice.test' }, true)
    expect(hiddenRepostersOf(ME)).toHaveLength(1)
    setRepostsHidden(ME, { did: ALICE, handle: 'alice.test' }, false)
    expect(hiddenReposterDids(ME).size).toBe(0)
    expect(setRepostsHidden(null, { did: ALICE, handle: 'a' }, true)).toBe('ok')
  })

  it('上限を超えては足さない', () => {
    const store = useHiddenRepostersStore()
    store.byAccount = {
      [ME]: Array.from({ length: MAX_HIDDEN_REPOSTERS }, (_, i) => ({ did: `did:plc:u${i}`, handle: `u${i}.test` })),
    }
    expect(setRepostsHidden(ME, { did: ALICE, handle: 'alice.test' }, true)).toBe('full')
    expect(setRepostsHidden(ME, { did: 'did:plc:u0', handle: 'u0.test' }, false)).toBe('ok')
    expect(setRepostsHidden(ME, { did: ALICE, handle: 'alice.test' }, true)).toBe('ok')
  })

  it('2 つのタブ: ほかのタブが保存した一覧に重ねて書き、消し合わない', () => {
    const store = useHiddenRepostersStore()
    // ほかのタブが BOB を足して保存した (このタブのメモリには入っていない)
    localStorage.setItem(HIDDEN_REPOSTERS_KEY, JSON.stringify({ byAccount: { [ME]: [{ did: BOB, handle: 'bob.test' }] } }))
    setRepostsHidden(ME, { did: ALICE, handle: 'alice.test' }, true)
    expect(store.byAccount[ME]!.map((e) => e.did).sort()).toEqual([ALICE, BOB].sort())
  })

  it('2 つのタブ: storage イベントで取り込む (不正な値は無視する)', () => {
    const store = useHiddenRepostersStore()
    applyStoredHiddenReposters(JSON.stringify({ byAccount: { [ME]: [{ did: BOB, handle: 'bob.test' }, { did: 1 }, null] } }))
    expect(store.byAccount[ME]).toEqual([{ did: BOB, handle: 'bob.test' }])
    applyStoredHiddenReposters('{broken')
    applyStoredHiddenReposters(null)
    applyStoredHiddenReposters(JSON.stringify({ byAccount: [] }))
    expect(store.byAccount[ME]).toEqual([{ did: BOB, handle: 'bob.test' }])
  })

  it('取り込んでも、設定 (redocean-settings) は書き換えない', () => {
    const settings = useSettingsStore()
    settings.features.deck = false
    applyStoredHiddenReposters(JSON.stringify({ byAccount: { [ME]: [{ did: BOB, handle: 'bob.test' }] } }))
    expect(settings.features.deck).toBe(false)
    expect('hiddenReposters' in settings.$state).toBe(false)
  })

  it('以前の保存 (redocean-settings の hiddenReposters) から移す', () => {
    localStorage.setItem('redocean-settings', JSON.stringify({ hiddenReposters: { [ME]: [{ did: BOB, handle: 'bob.test' }, { bad: 1 }] } }))
    migrateLegacyHiddenReposters()
    expect(JSON.parse(localStorage.getItem(HIDDEN_REPOSTERS_KEY)!)).toEqual({ byAccount: { [ME]: [{ did: BOB, handle: 'bob.test' }] } })
    // 新しいキーがあれば上書きしない
    localStorage.setItem('redocean-settings', JSON.stringify({ hiddenReposters: { [ME]: [{ did: ALICE, handle: 'a' }] } }))
    migrateLegacyHiddenReposters()
    expect(localStorage.getItem(HIDDEN_REPOSTERS_KEY)).not.toContain(ALICE)
    // 壊れた保存でも落ちない
    localStorage.clear()
    localStorage.setItem('redocean-settings', '{broken')
    migrateLegacyHiddenReposters()
    expect(localStorage.getItem(HIDDEN_REPOSTERS_KEY)).toBeNull()
  })

  it('公開の設定の同期には含めない (誰をどうしたかに当たるため)', () => {
    setRepostsHidden(ME, { did: ALICE, handle: 'alice.test' }, true)
    const json = JSON.stringify(buildSyncedSettings(ME))
    expect(json).not.toContain(ALICE)
    expect(json).not.toContain('alice.test')
  })

  it('preferences の写しを作って 1 つのフィードだけ書き換える', () => {
    const p = prefs({
      home: { hideReplies: true, hideRepliesByUnfollowed: true, hideRepliesByLikeCount: 0, hideReposts: false, hideQuotePosts: false },
    })
    const next = withFeedViewPref(p, FEED, { hideReposts: true })
    expect(next.feedViewPrefs[FEED]!.hideReposts).toBe(true)
    expect(next.feedViewPrefs[FEED]!.hideQuotePosts).toBe(false)
    expect(next.feedViewPrefs.home!.hideReplies).toBe(true)
    expect(p.feedViewPrefs[FEED]).toBeUndefined()
  })

  describe('フィードの切り替えの保存', () => {
    it('先に画面へ反映し、Bluesky の preferences に保存する', async () => {
      const store = { prefs: prefs(), userDid: ME }
      const agent = { did: ME, setFeedViewPrefs: vi.fn(async () => {}) }
      await expect(setFeedViewHidden(agent, store, FEED, 'hideReposts', true)).resolves.toBe(true)
      expect(agent.setFeedViewPrefs).toHaveBeenCalledWith(FEED, { hideReposts: true })
      expect(store.prefs.feedViewPrefs[FEED]!.hideReposts).toBe(true)
    })

    it('失敗したら元に戻す', async () => {
      const store = { prefs: prefs(), userDid: ME }
      const agent = { did: ME, setFeedViewPrefs: vi.fn(async () => Promise.reject(new Error('net'))) }
      await expect(setFeedViewHidden(agent, store, FEED, 'hideQuotePosts', true)).rejects.toThrow('net')
      expect(store.prefs.feedViewPrefs[FEED]!.hideQuotePosts).toBe(false)
    })

    it('保存中の二重押しは送らない', async () => {
      const store = { prefs: prefs(), userDid: ME }
      let done!: () => void
      const agent = { did: ME, setFeedViewPrefs: vi.fn(() => new Promise<void>((r) => (done = r))) }
      const first = setFeedViewHidden(agent, store, LIST, 'hideReposts', true)
      await expect(setFeedViewHidden(agent, store, LIST, 'hideReposts', false)).resolves.toBe(false)
      done()
      await first
      expect(agent.setFeedViewPrefs).toHaveBeenCalledTimes(1)
    })

    it('保存中にアカウントが替わったら、失敗しても元に戻さない', async () => {
      const store = { prefs: prefs(), userDid: ME as string | null }
      const agent = {
        did: ME,
        setFeedViewPrefs: vi.fn(async () => {
          store.userDid = ALICE
          throw new Error('net')
        }),
      }
      await expect(setFeedViewHidden(agent, store, FEED, 'hideReposts', true)).rejects.toThrow('net')
      expect(store.prefs.feedViewPrefs[FEED]!.hideReposts).toBe(true)
    })

    it('保存中の印はアカウントごと', async () => {
      let done!: () => void
      const a = { did: ME, setFeedViewPrefs: vi.fn(() => new Promise<void>((r) => (done = r))) }
      const first = setFeedViewHidden(a, { prefs: prefs(), userDid: ME }, FEED, 'hideReposts', true)
      const b = { did: ALICE, setFeedViewPrefs: vi.fn(async () => {}) }
      await expect(setFeedViewHidden(b, { prefs: prefs(), userDid: ALICE }, FEED, 'hideReposts', true)).resolves.toBe(true)
      done()
      await first
    })

    it('別のアカウントの agent では書かない', async () => {
      const store = { prefs: prefs(), userDid: ME }
      const agent = { did: ALICE, setFeedViewPrefs: vi.fn(async () => {}) }
      await expect(setFeedViewHidden(agent, store, FEED, 'hideReposts', true)).resolves.toBe(false)
      expect(agent.setFeedViewPrefs).not.toHaveBeenCalled()
    })
  })
})
