import { watch } from 'vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { hasAgent, useAgent } from '@/lib/agent'
import { bootstrap } from '@/lib/bootstrap'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import type { BlockExpiryEntry, MuteExpiryEntry, SoftMuteEntry } from '@/stores/settings'
import { AtUri } from '@atproto/api'
import { toggleBlock } from '@/lib/actions'
import type { AnyProfileView, FeedViewPost } from '@/types'

// ---- 期限付きミュート (#67) ----
// Bluesky のミュートに期限はないため、解除予定を端末に保存し、redocean を開いている間に解除する。
// redocean を開かない限り解除されない。

export const MUTE_DURATIONS = ['forever', 'hour', 'day', 'week'] as const
export type MuteDuration = (typeof MUTE_DURATIONS)[number]

const HOUR = 60 * 60 * 1000
const DURATION_MS: Record<Exclude<MuteDuration, 'forever'>, number> = { hour: HOUR, day: 24 * HOUR, week: 7 * 24 * HOUR }

/** 解除する日時 (無期限は null) */
export function muteUntil(duration: MuteDuration, now = Date.now()): string | null {
  return duration === 'forever' ? null : new Date(now + DURATION_MS[duration]).toISOString()
}

/** 解除の時刻を過ぎた相手の DID (日時が読めないものも解除する) */
export function dueExpiries(entries: Record<string, MuteExpiryEntry> | undefined, now = Date.now()): string[] {
  return Object.entries(entries ?? {})
    .filter(([, e]) => {
      const t = Date.parse(e.until)
      return Number.isNaN(t) || t <= now
    })
    .map(([did]) => did)
}

export function muteExpiryOf(accountDid: string | null, target: string): MuteExpiryEntry | null {
  if (!accountDid) return null
  return useSettingsStore().muteExpiry[accountDid]?.[target] ?? null
}

export function setMuteExpiry(accountDid: string | null, target: { did: string; handle: string }, until: string | null) {
  if (!accountDid) return
  const settings = useSettingsStore()
  const current = { ...(settings.muteExpiry[accountDid] ?? {}) }
  if (until) current[target.did] = { until, handle: target.handle }
  else delete current[target.did]
  settings.muteExpiry = { ...settings.muteExpiry, [accountDid]: current }
}

/** 期間を指定してミュートする (無期限なら解除予定を消す) */
export async function muteFor(accountDid: string, profile: AnyProfileView, duration: MuteDuration): Promise<void> {
  await useAgent().mute(profile.did)
  if (!profile.viewer) profile.viewer = {}
  profile.viewer.muted = true
  setMuteExpiry(accountDid, profile, muteUntil(duration))
}

/** 期限を過ぎたミュートを解除する (アクティブなアカウントのみ)。戻り値は解除した人数 */
export async function processExpiredMutes(now = Date.now()): Promise<number> {
  const accounts = useAccountsStore()
  const settings = useSettingsStore()
  const did = accounts.activeDid
  if (!did || !hasAgent()) return 0
  const agent = useAgent()
  let n = 0
  for (const target of dueExpiries(settings.muteExpiry[did], now)) {
    try {
      await agent.unmute(target)
      n++
    } catch {
      // 失敗したら次回に再試行する
      continue
    }
    if (accounts.activeDid !== did) break
    const entry = settings.muteExpiry[did]?.[target]
    if (entry) setMuteExpiry(did, { did: target, handle: entry.handle }, null)
  }
  return n
}

// ---- 期限付きブロック (#107) ----
// ブロックにも期限はないため、ブロックのレコードの URI と解除予定を端末に保存し、期限を過ぎたらレコードを消す。
// 期限付きミュートと同じく、redocean を開いている間にしか解除されない。

const BLOCK_COLLECTION = 'app.bsky.graph.block'

/** 解除してよいブロックのレコードの rkey (自分のリポジトリの app.bsky.graph.block 以外は null) */
export function blockRkeyOf(uri: string | undefined, accountDid: string): string | null {
  if (!uri) return null
  try {
    const u = new AtUri(uri)
    return u.host === accountDid && u.collection === BLOCK_COLLECTION && u.rkey ? u.rkey : null
  } catch {
    return null
  }
}

export function blockExpiryOf(accountDid: string | null, target: string): BlockExpiryEntry | null {
  if (!accountDid) return null
  return useSettingsStore().blockExpiry[accountDid]?.[target] ?? null
}

export function setBlockExpiry(
  accountDid: string | null,
  target: { did: string; handle: string },
  expiry: { until: string; uri: string } | null,
) {
  if (!accountDid) return
  const settings = useSettingsStore()
  const current = { ...(settings.blockExpiry[accountDid] ?? {}) }
  if (expiry) current[target.did] = { until: expiry.until, uri: expiry.uri, handle: target.handle }
  else delete current[target.did]
  settings.blockExpiry = { ...settings.blockExpiry, [accountDid]: current }
}

/** 期間を指定してブロックする (無期限なら解除予定を消す)。すでにブロック中なら期限だけ付け直す */
export async function blockFor(accountDid: string, profile: AnyProfileView, duration: MuteDuration): Promise<void> {
  // 操作中にアカウントを切り替えたとき、別のアカウントでブロックしたり、別のアカウントの解除予定として保存したりしない
  if (useAgent().did !== accountDid) throw new Error('The active account has changed')
  if (!profile.viewer?.blocking) await toggleBlock(profile)
  if (useAgent().did !== accountDid) throw new Error('The active account has changed')
  const until = muteUntil(duration)
  const uri = profile.viewer?.blocking
  setBlockExpiry(accountDid, profile, until && uri ? { until, uri } : null)
}

/** 期限を過ぎたブロックを解除する (アクティブなアカウントのみ)。戻り値は解除した人数 */
export async function processExpiredBlocks(now = Date.now()): Promise<number> {
  const accounts = useAccountsStore()
  const settings = useSettingsStore()
  const did = accounts.activeDid
  if (!did || !hasAgent()) return 0
  const agent = useAgent()
  let n = 0
  for (const target of dueExpiries(settings.blockExpiry[did], now)) {
    const entry = settings.blockExpiry[did]?.[target]
    const rkey = blockRkeyOf(entry?.uri, did)
    if (rkey) {
      try {
        await agent.app.bsky.graph.block.delete({ repo: did, rkey })
        n++
      } catch {
        // 失敗したら次回に再試行する
        continue
      }
    }
    if (accounts.activeDid !== did) break
    // 解除できない (自分のブロックのレコードではない) ものは予定だけ消す
    setBlockExpiry(did, { did: target, handle: entry?.handle ?? '' }, null)
  }
  return n
}

/**
 * 起動時・アカウントの切り替え時・開いている間は 1 分ごとに、期限を過ぎたミュート・ブロックを解除する
 * (期限付きミュート #67 / 期限付きブロック #107)
 */
export function useMuteExpiry(interval = 60_000) {
  const accounts = useAccountsStore()
  const settings = useSettingsStore()
  const visibility = useDocumentVisibility()
  let running = false
  async function tick() {
    const mutes = settings.features.timedMute
    const blocks = settings.features.timedBlock
    if (running || (!mutes && !blocks) || !accounts.isLoggedIn) return
    running = true
    try {
      // 起動直後はセッションの再開 (bootstrap) を待ってから解除する
      await bootstrap().catch(() => undefined)
      if (mutes) await processExpiredMutes()
      if (blocks) await processExpiredBlocks()
    } finally {
      running = false
    }
  }
  useIntervalFn(tick, interval, { immediateCallback: true })
  watch(visibility, (v) => v === 'visible' && tick())
  watch(() => accounts.activeDid, tick)
}

// ---- 弱いミュート (#68) ----
// サーバのミュートは使わず、端末のリストでフィードからだけ隠す (返信・通知・プロフィールでは表示する)。

export function softMutedDids(accountDid: string | null): Set<string> {
  if (!accountDid) return new Set()
  return new Set((useSettingsStore().softMutes[accountDid] ?? []).map((e) => e.did))
}

export function isSoftMuted(accountDid: string | null, did: string): boolean {
  return Boolean(accountDid && (useSettingsStore().softMutes[accountDid] ?? []).some((e) => e.did === did))
}

/** フィードの項目を弱いミュートで隠すか (投稿者・リポストした人のどちらかが対象なら隠す) */
export function isSoftMutedItem(item: Pick<FeedViewPost, 'post' | 'reason'>, dids: Set<string>): boolean {
  if (dids.size === 0) return false
  if (dids.has(item.post.author.did)) return true
  const by = (item.reason as { by?: { did?: string } } | undefined)?.by?.did
  return Boolean(by && dids.has(by))
}

export function setSoftMute(accountDid: string | null, profile: AnyProfileView, on: boolean) {
  if (!accountDid) return
  const settings = useSettingsStore()
  const list = (settings.softMutes[accountDid] ?? []).filter((e) => e.did !== profile.did)
  if (on) {
    const entry: SoftMuteEntry = { did: profile.did, handle: profile.handle }
    if (profile.displayName) entry.displayName = profile.displayName
    if (profile.avatar) entry.avatar = profile.avatar
    list.unshift(entry)
  }
  settings.softMutes = { ...settings.softMutes, [accountDid]: list }
}
