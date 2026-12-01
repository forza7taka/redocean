/**
 * リポスト・引用を隠す (#104)
 *
 * - フィードごと: Bluesky の preferences の feedViewPref (feed にフィード / リストの AT-URI。Following は 'home') の
 *   hideReposts・hideQuotePosts を使う。Bluesky の非公開の設定なので、ほかの端末でも効く。
 * - 人ごと: 特定の人のリポストだけを隠す。「誰をどうしたか」に当たるため、この端末にアカウントごとに保存し、
 *   公開の設定の同期には含めない (ドメインのミュート #193 と同じ扱い)。
 */
import { markRaw } from 'vue'
import { useEventListener } from '@vueuse/core'
import type { BskyFeedViewPreference, BskyPreferences } from '@atproto/api'
import { useSettingsStore } from '@/stores/settings'
import { useBskyStore } from '@/stores/bsky'
import type { SoftMuteEntry } from '@/stores/settings'
import type { AnyProfileView, FeedViewPost, SavedFeed } from '@/types'

/** 1 アカウントでリポストを隠せる人数 */
export const MAX_HIDDEN_REPOSTERS = 1000

/** Following (ホームのタイムライン) の feedViewPref のキー。公式アプリと同じ */
export const HOME_FEED_VIEW_KEY = 'home'

const FEED_URI = /^at:\/\/[^/]+\/app\.bsky\.(feed\.generator|graph\.list)\/[^/]+$/

/** feedViewPref のキー (Following は 'home'、カスタムフィード・リストは AT-URI)。それ以外は null */
export function feedViewKey(feed: Pick<SavedFeed, 'type' | 'value'>): string | null {
  if (feed.type === 'timeline') return HOME_FEED_VIEW_KEY
  if ((feed.type === 'feed' || feed.type === 'list') && FEED_URI.test(feed.value)) return feed.value
  return null
}

export type RepostQuotePrefs = Pick<BskyFeedViewPreference, 'hideReposts' | 'hideQuotePosts'>

/**
 * リスト・カスタムフィードの表示設定。リポストと引用だけを使う
 * (返信の絞り込みは Following のための設定なので、ほかのフィードには当てはめない)
 */
export function repostQuotePrefsOf(prefs: BskyPreferences | null | undefined, key: string | null): RepostQuotePrefs | null {
  if (!key || key === HOME_FEED_VIEW_KEY) return null
  const p = prefs?.feedViewPrefs?.[key]
  if (!p || (!p.hideReposts && !p.hideQuotePosts)) return null
  return { hideReposts: Boolean(p.hideReposts), hideQuotePosts: Boolean(p.hideQuotePosts) }
}

/**
 * 一覧に渡す表示設定。Following は従来どおり Bluesky の home の設定 (基本機能)、
 * リスト・カスタムフィードは機能がオンのときだけリポスト・引用の設定を使う
 */
export function viewPrefsForFeed(feed: Pick<SavedFeed, 'type' | 'value'>): Partial<BskyFeedViewPreference> | null {
  const bsky = useBskyStore()
  if (feed.type === 'timeline') return bsky.homeFeedViewPrefs
  if (!useSettingsStore().features.repostFilter) return null
  return repostQuotePrefsOf(bsky.prefs, feedViewKey(feed))
}

/** preferences の feedViewPrefs の 1 つを書き換えた写しを作る (画面にすぐ反映するため) */
export function withFeedViewPref(prefs: BskyPreferences, key: string, patch: Partial<RepostQuotePrefs>): BskyPreferences {
  const current = prefs.feedViewPrefs[key] ?? {
    hideReplies: false,
    hideRepliesByUnfollowed: true,
    hideRepliesByLikeCount: 0,
    hideReposts: false,
    hideQuotePosts: false,
  }
  return { ...prefs, feedViewPrefs: { ...prefs.feedViewPrefs, [key]: { ...current, ...patch } } }
}

/** 引用の投稿か (埋め込みが投稿の引用。画像付きの引用も含む) */
export function isQuotePost(post: { embed?: { $type?: string } | unknown }): boolean {
  return String((post.embed as { $type?: string } | undefined)?.$type ?? '').startsWith('app.bsky.embed.record')
}

// ---- 人ごとにリポストを隠す ----

export function hiddenRepostersOf(accountDid: string | null): SoftMuteEntry[] {
  if (!accountDid) return []
  return useSettingsStore().hiddenReposters[accountDid] ?? []
}

export function hiddenReposterDids(accountDid: string | null): Set<string> {
  return new Set(hiddenRepostersOf(accountDid).map((e) => e.did))
}

export function isRepostHidden(accountDid: string | null, did: string): boolean {
  return hiddenRepostersOf(accountDid).some((e) => e.did === did)
}

/**
 * フィードの項目を「この人のリポストを隠す」で隠すか。
 * リポストだけが対象 (引用はその人自身の投稿なので隠さない)。自分のリポスト・自分の投稿のリポストは隠さない。
 */
export function isHiddenRepostItem(item: Pick<FeedViewPost, 'post' | 'reason'>, dids: ReadonlySet<string>, me: string | null): boolean {
  if (dids.size === 0) return false
  const reason = item.reason as { $type?: string; by?: { did?: unknown } } | undefined
  if (reason?.$type !== 'app.bsky.feed.defs#reasonRepost') return false
  const by = typeof reason.by?.did === 'string' ? reason.by.did : null
  if (!by || by === me) return false
  if (me && item.post.author.did === me) return false
  return dids.has(by)
}

/** ほかのタブが保存した最新の一覧 (読めなければ null) */
function storedListOf(accountDid: string): SoftMuteEntry[] | null {
  try {
    const raw = localStorage.getItem('redocean-settings')
    const list = raw ? (JSON.parse(raw) as { hiddenReposters?: Record<string, unknown> })?.hiddenReposters?.[accountDid] : null
    return Array.isArray(list) ? list.filter((e): e is SoftMuteEntry => typeof e?.did === 'string' && typeof e?.handle === 'string') : null
  } catch {
    return null
  }
}

export type SetHideRepostsResult = 'ok' | 'self' | 'full'

/**
 * この人のリポストを隠す / 隠すのをやめる。
 * 2 つのタブで別々に操作しても消し合わないよう、保存済みの最新の一覧に重ねて書く。
 */
export function setRepostsHidden(
  accountDid: string | null,
  profile: Pick<AnyProfileView, 'did' | 'handle' | 'displayName' | 'avatar'>,
  on: boolean,
): SetHideRepostsResult {
  if (!accountDid) return 'ok'
  if (on && profile.did === accountDid) return 'self'
  const settings = useSettingsStore()
  const base = storedListOf(accountDid) ?? settings.hiddenReposters[accountDid] ?? []
  const list = base.filter((e) => e.did !== profile.did)
  if (on) {
    if (list.length >= MAX_HIDDEN_REPOSTERS) return 'full'
    const entry: SoftMuteEntry = { did: profile.did, handle: profile.handle }
    if (profile.displayName) entry.displayName = profile.displayName
    if (profile.avatar) entry.avatar = profile.avatar
    list.unshift(entry)
  }
  settings.hiddenReposters = { ...settings.hiddenReposters, [accountDid]: list }
  return 'ok'
}

/**
 * ほかのタブで一覧が変わったら取り込む (取り込まないと、このタブの次の保存で消してしまうため)。
 * storage イベントの newValue (redocean-settings の JSON) を渡す。
 */
export function applyStoredHiddenReposters(newValue: string | null) {
  if (!newValue) return
  let parsed: unknown
  try {
    parsed = (JSON.parse(newValue) as { hiddenReposters?: unknown })?.hiddenReposters
  } catch {
    return
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return
  const next: Record<string, SoftMuteEntry[]> = {}
  for (const [did, list] of Object.entries(parsed as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue
    next[did] = list.filter((e): e is SoftMuteEntry => typeof e?.did === 'string' && typeof e?.handle === 'string')
  }
  const settings = useSettingsStore()
  if (JSON.stringify(next) !== JSON.stringify(settings.hiddenReposters)) settings.hiddenReposters = next
}

// ---- フィードごとの切り替え ----

const savingKeys = new Set<string>()
function patchOf(field: 'hideReposts' | 'hideQuotePosts', value: boolean): Partial<RepostQuotePrefs> {
  return field === 'hideReposts' ? { hideReposts: value } : { hideQuotePosts: value }
}

/**
 * フィードのリポスト / 引用の非表示を切り替え、Bluesky の preferences に保存する。
 * 先に画面へ反映し、保存に失敗したら元に戻して例外を投げる。同じフィードの保存中は何もしない (false)。
 */
export async function setFeedViewHidden(
  agent: { did?: string; setFeedViewPrefs(feed: string, pref: Partial<BskyFeedViewPreference>): Promise<void> },
  store: { prefs: BskyPreferences | null; userDid: string | null },
  key: string,
  field: 'hideReposts' | 'hideQuotePosts',
  value: boolean,
): Promise<boolean> {
  const before = store.prefs
  if (!before || savingKeys.has(key)) return false
  // 読み込んだ preferences と別のアカウントの agent では書かない (アカウントの切り替え直後)
  if (agent.did && store.userDid && agent.did !== store.userDid) return false
  savingKeys.add(key)
  store.prefs = markRaw(withFeedViewPref(before, key, patchOf(field, value)))
  try {
    await agent.setFeedViewPrefs(key, patchOf(field, value))
    return true
  } catch (e) {
    // 保存中にほかの操作で preferences が置き換わっていなければ戻す
    if (store.prefs?.feedViewPrefs[key]?.[field] === value)
      store.prefs = markRaw(withFeedViewPref(store.prefs, key, patchOf(field, !value)))
    throw e
  } finally {
    savingKeys.delete(key)
  }
}

/** ほかのタブでリポストを隠す相手を変えたら、このタブにも取り込む (App で 1 回だけ呼ぶ) */
export function useHiddenRepostersSync() {
  useEventListener(window, 'storage', (e: StorageEvent) => {
    if (e.key === 'redocean-settings') applyStoredHiddenReposters(e.newValue)
  })
}
