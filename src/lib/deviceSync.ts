import { ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import type { Agent } from '@atproto/api'
import { hasAgent, useAgent } from '@/lib/agent'
import { sanitizeColumns } from '@/lib/deck'
import type { DeckColumn } from '@/lib/deck'
import { MAX_MUTED_DOMAINS, normalizeDomain } from '@/lib/domainMute'
import { blockRkeyOf } from '@/lib/mutes'
import { normalizeNote } from '@/lib/profileNotes'
import { MAX_HIDDEN_REPOSTERS } from '@/lib/repostFilter'
import { SEARCH_TABS_MAX, sanitizeSearchTabs } from '@/lib/searchTabs'
import { PERSONAL_COLLECTIONS, ensurePersonalSpace, listOwnSpaceRecords, personalSpaceRef, putOwnSpaceRecord } from '@/lib/space'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useDeviceSyncStore } from '@/stores/deviceSync'
import type { DeviceSyncMeta } from '@/stores/deviceSync'
import { useHiddenRepostersStore } from '@/stores/hiddenReposters'
import { MAX_READ_MARKERS, useReadMarkersStore } from '@/stores/readMarkers'
import { useSettingsStore } from '@/stores/settings'
import type { BlockExpiryEntry, MuteExpiryEntry, SoftMuteEntry } from '@/stores/settings'

/**
 * 端末だけに保存しているデータを、自分だけのスペースで同期する (#218。features.spaceDeviceSync)。
 *
 * - 保存先: そのアカウントの DID の自分だけのスペースの org.forza7.redocean.deviceData。rkey はカテゴリ名。
 *   アカウントごとのデータは、そのアカウントの分だけを入れる (別のアカウントとのつながりが分からないように)。
 * - 入れないもの: 端末ごとに変えたいもの (動画の音量・通知の許可など) と秘密 (翻訳の API キー・トークン)。
 * - 同時に変えたとき (カテゴリごと):
 *   - 初めて同期するとき: 両方を合わせる (一覧は和集合。デッキの列だけはサーバーのものを使う)。
 *   - それ以降: 新しく変えたほう (この端末で変えた日時とサーバーの updatedAt を比べる) を使う (後勝ち)。
 *   - 既読位置: いつもフィードごとに進んだほうを使う (どちらの端末で読んでも、戻らない)。
 * - 取り込むときは型と上限を確かめ、知らない項目・不正な値は捨てる (他の端末から来たデータでも信用しない)。
 */

export const DEVICE_DATA_COLLECTION = PERSONAL_COLLECTIONS.deviceData
const VERSION = 1
/** 1 つのレコードの大きさの上限 (バイト)。超えるカテゴリは同期しない (画面に出す) */
export const MAX_RECORD_BYTES = 300_000

export const DEVICE_SYNC_CATEGORIES = [
  'mutedDomains',
  'hiddenReposters',
  'profileNotes',
  'readMarkers',
  'muteExpiry',
  'blockExpiry',
  'softMutes',
  'deck',
  'searchTabs',
] as const
export type DeviceSyncCategory = (typeof DEVICE_SYNC_CATEGORIES)[number]

/** 同期する既読位置 (キーは「フィードの種類:値」。アカウントの DID は付けない) */
export interface SyncedReadMarker {
  key: string
  sortAt: string
  at: number
}

export interface DeviceDataValues {
  mutedDomains: string[]
  hiddenReposters: SoftMuteEntry[]
  profileNotes: Record<string, string>
  readMarkers: Record<string, SyncedReadMarker>
  muteExpiry: Record<string, MuteExpiryEntry>
  blockExpiry: Record<string, BlockExpiryEntry>
  softMutes: SoftMuteEntry[]
  deck: DeckColumn[]
  searchTabs: string[]
}

// ---- 検証 ----

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const DID = /^did:[a-z]+:[a-zA-Z0-9._:%-]{1,240}$/
const HANDLE = /^[a-zA-Z0-9.-]{1,253}$/
const isDid = (v: unknown): v is string => typeof v === 'string' && DID.test(v)
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/
// eslint-disable-next-line no-control-regex
const CONTROL_ALL = /[\u0000-\u001f\u007f]/g
const MAX_LIST = 1000
const MAX_MAP = 1000

function isoOrNull(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 40 || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return null
  return Number.isNaN(Date.parse(v)) ? null : v
}

const timeOf = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : NaN
  return Number.isNaN(t) ? 0 : t
}

/** 画像の URL は https だけを通す (javascript: などを表示に使わない) */
function httpsUrl(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 2000) return undefined
  try {
    return new URL(v).protocol === 'https:' ? v : undefined
  } catch {
    return undefined
  }
}

function sanitizePeople(value: unknown, owner: string | null, max: number): SoftMuteEntry[] | null {
  if (!Array.isArray(value)) return null
  const out: SoftMuteEntry[] = []
  const seen = new Set<string>()
  for (const e of value) {
    if (!isRecord(e) || !isDid(e.did) || e.did === owner || seen.has(e.did)) continue
    if (typeof e.handle !== 'string' || !HANDLE.test(e.handle)) continue
    const entry: SoftMuteEntry = { did: e.did, handle: e.handle }
    if (typeof e.displayName === 'string' && e.displayName) entry.displayName = e.displayName.replace(CONTROL_ALL, '').slice(0, 640)
    const avatar = httpsUrl(e.avatar)
    if (avatar) entry.avatar = avatar
    seen.add(e.did)
    out.push(entry)
    if (out.length >= max) break
  }
  return out
}

function sanitizeExpiry(value: unknown, owner: string, withUri: boolean): Record<string, BlockExpiryEntry> | null {
  if (!isRecord(value)) return null
  const out: Record<string, BlockExpiryEntry> = {}
  let n = 0
  for (const [target, e] of Object.entries(value)) {
    if (!isDid(target) || !isRecord(e)) continue
    const until = isoOrNull(e.until)
    if (!until) continue
    const handle = typeof e.handle === 'string' && (e.handle === '' || HANDLE.test(e.handle)) ? e.handle : ''
    if (withUri) {
      // 自分のリポジトリのブロックのレコードだけ (他人のレコードを消そうとしない)
      if (typeof e.uri !== 'string' || !blockRkeyOf(e.uri, owner)) continue
      out[target] = { until, handle, uri: e.uri }
    } else {
      out[target] = { until, handle } as BlockExpiryEntry
    }
    if (++n >= MAX_MAP) break
  }
  return out
}

const sanitizers: { [K in DeviceSyncCategory]: (raw: unknown, owner: string) => DeviceDataValues[K] | null } = {
  mutedDomains(raw) {
    if (!Array.isArray(raw)) return null
    const set = new Set<string>()
    for (const v of raw) {
      const d = typeof v === 'string' && v.length <= 300 ? normalizeDomain(v) : null
      if (d) set.add(d)
      if (set.size >= MAX_MUTED_DOMAINS) break
    }
    return [...set].sort()
  },
  hiddenReposters: (raw, owner) => sanitizePeople(raw, owner, MAX_HIDDEN_REPOSTERS),
  softMutes: (raw) => sanitizePeople(raw, null, MAX_LIST),
  profileNotes(raw) {
    if (!isRecord(raw)) return null
    const out: Record<string, string> = {}
    let n = 0
    for (const [target, note] of Object.entries(raw)) {
      if (!isDid(target) || typeof note !== 'string' || note.length > 10_000) continue
      const text = normalizeNote(note)
      if (!text) continue
      out[target] = text
      if (++n >= MAX_MAP) break
    }
    return out
  },
  readMarkers(raw) {
    if (!isRecord(raw)) return null
    const entries: [string, SyncedReadMarker][] = []
    for (const [feed, m] of Object.entries(raw)) {
      if (feed.length > 600 || feed.includes('|') || !/^[a-z]+:/.test(feed) || CONTROL.test(feed) || !isRecord(m)) continue
      const sortAt = isoOrNull(m.sortAt)
      if (typeof m.key !== 'string' || m.key.length > 1000 || !sortAt) continue
      const at = typeof m.at === 'number' && Number.isFinite(m.at) && m.at >= 0 ? Math.floor(m.at) : 0
      entries.push([feed, { key: m.key, sortAt, at }])
    }
    // 新しく読んだものから上限まで
    entries.sort((a, b) => b[1].at - a[1].at)
    return Object.fromEntries(entries.slice(0, MAX_READ_MARKERS))
  },
  muteExpiry: (raw, owner) => sanitizeExpiry(raw, owner, false) as Record<string, MuteExpiryEntry> | null,
  blockExpiry: (raw, owner) => sanitizeExpiry(raw, owner, true),
  deck: (raw) => (Array.isArray(raw) ? sanitizeColumns(raw) : null),
  searchTabs: (raw) => sanitizeSearchTabs(raw),
}

/** 他の端末から来たデータを検証する (形が違えば null。知らない項目・不正な値は捨てる) */
export function sanitizeCategory<K extends DeviceSyncCategory>(category: K, raw: unknown, owner: string): DeviceDataValues[K] | null {
  return sanitizers[category](raw, owner) as DeviceDataValues[K] | null
}

// ---- 端末のデータの読み書き ----

const READ_MARKER_SEP = '|'

/** この端末のデータを、同期する形にして読む (そのアカウントの分だけ) */
export function readLocal<K extends DeviceSyncCategory>(category: K, did: string): DeviceDataValues[K] {
  const settings = useSettingsStore()
  let raw: unknown
  switch (category) {
    case 'mutedDomains':
      raw = settings.mutedDomains[did] ?? []
      break
    case 'hiddenReposters':
      raw = useHiddenRepostersStore().byAccount[did] ?? []
      break
    case 'profileNotes':
      raw = settings.profileNotes[did] ?? {}
      break
    case 'readMarkers': {
      const prefix = did + READ_MARKER_SEP
      raw = Object.fromEntries(
        Object.entries(useReadMarkersStore().markers)
          .filter(([id]) => id.startsWith(prefix))
          .map(([id, m]) => [id.slice(prefix.length), m]),
      )
      break
    }
    case 'muteExpiry':
      raw = settings.muteExpiry[did] ?? {}
      break
    case 'blockExpiry':
      raw = settings.blockExpiry[did] ?? {}
      break
    case 'softMutes':
      raw = settings.softMutes[did] ?? []
      break
    case 'deck':
      raw = settings.deck[did] ?? []
      break
    case 'searchTabs':
      raw = settings.searchTabs
      break
  }
  return sanitizeCategory(category, raw, did) ?? emptyOf(category)
}

/** 同期した内容を、この端末のそのアカウントの分に書く */
export function writeLocal<K extends DeviceSyncCategory>(category: K, did: string, value: DeviceDataValues[K]): void {
  const settings = useSettingsStore()
  switch (category) {
    case 'mutedDomains':
      settings.mutedDomains = { ...settings.mutedDomains, [did]: value as string[] }
      break
    case 'hiddenReposters': {
      const store = useHiddenRepostersStore()
      store.byAccount = { ...store.byAccount, [did]: value as SoftMuteEntry[] }
      break
    }
    case 'profileNotes': {
      const next = { ...settings.profileNotes }
      const notes = value as Record<string, string>
      if (Object.keys(notes).length) next[did] = notes
      else delete next[did]
      settings.profileNotes = next
      break
    }
    case 'readMarkers': {
      const store = useReadMarkersStore()
      const prefix = did + READ_MARKER_SEP
      const next = Object.fromEntries(Object.entries(store.markers).filter(([id]) => !id.startsWith(prefix)))
      for (const [feed, m] of Object.entries(value as Record<string, SyncedReadMarker>)) next[prefix + feed] = { ...m }
      const ids = Object.keys(next)
      if (ids.length > MAX_READ_MARKERS) {
        ids
          .sort((a, b) => next[a]!.at - next[b]!.at)
          .slice(0, ids.length - MAX_READ_MARKERS)
          .forEach((id) => delete next[id])
      }
      store.markers = next
      break
    }
    case 'muteExpiry':
      settings.muteExpiry = { ...settings.muteExpiry, [did]: value as Record<string, MuteExpiryEntry> }
      break
    case 'blockExpiry':
      settings.blockExpiry = { ...settings.blockExpiry, [did]: value as Record<string, BlockExpiryEntry> }
      break
    case 'softMutes':
      settings.softMutes = { ...settings.softMutes, [did]: value as SoftMuteEntry[] }
      break
    case 'deck':
      settings.deck = { ...settings.deck, [did]: value as DeckColumn[] }
      break
    case 'searchTabs':
      settings.searchTabs = value as string[]
      break
  }
}

function emptyOf<K extends DeviceSyncCategory>(category: K): DeviceDataValues[K] {
  const lists: DeviceSyncCategory[] = ['mutedDomains', 'hiddenReposters', 'softMutes', 'deck', 'searchTabs']
  return (lists.includes(category) ? [] : {}) as DeviceDataValues[K]
}

const isEmpty = (v: unknown) => (Array.isArray(v) ? v.length === 0 : Object.keys(v as object).length === 0)

// ---- まとめ方 ----

function unionBy<T>(a: readonly T[], b: readonly T[], key: (v: T) => string, max: number): T[] {
  const seen = new Set(a.map(key))
  return [...a, ...b.filter((v) => !seen.has(key(v)))].slice(0, max)
}

/** 既読位置: フィードごとに進んだほう (sortAt が新しいほう) を使う */
export function mergeReadMarkers(
  local: Record<string, SyncedReadMarker>,
  remote: Record<string, SyncedReadMarker>,
): Record<string, SyncedReadMarker> {
  const out: Record<string, SyncedReadMarker> = { ...local }
  for (const [feed, r] of Object.entries(remote)) {
    const l = out[feed]
    if (!l) out[feed] = { ...r }
    else if (timeOf(r.sortAt) > timeOf(l.sortAt)) out[feed] = { ...r, at: Math.max(r.at, l.at) }
    // 同じ位置なら、読んだ日時だけ新しいほうにそろえる (端末どうしで書き合いにならないように)
    else if (timeOf(r.sortAt) === timeOf(l.sortAt)) out[feed] = { ...l, at: Math.max(r.at, l.at) }
  }
  const entries = Object.entries(out).sort((a, b) => b[1].at - a[1].at)
  return Object.fromEntries(entries.slice(0, MAX_READ_MARKERS))
}

/** 初めて同期するとき (この端末とサーバーの両方にデータがある) のまとめ方。この端末の値を優先し、サーバーにだけあるものを足す */
export function firstMerge<K extends DeviceSyncCategory>(
  category: K,
  local: DeviceDataValues[K],
  remote: DeviceDataValues[K],
): DeviceDataValues[K] {
  const people = (l: SoftMuteEntry[], r: SoftMuteEntry[], max: number) => unionBy(l, r, (e) => e.did, max)
  switch (category) {
    case 'mutedDomains':
      return [...new Set([...(local as string[]), ...(remote as string[])])].sort().slice(0, MAX_MUTED_DOMAINS) as DeviceDataValues[K]
    case 'hiddenReposters':
      return people(local as SoftMuteEntry[], remote as SoftMuteEntry[], MAX_HIDDEN_REPOSTERS) as DeviceDataValues[K]
    case 'softMutes':
      return people(local as SoftMuteEntry[], remote as SoftMuteEntry[], MAX_LIST) as DeviceDataValues[K]
    case 'searchTabs':
      return unionBy(local as string[], remote as string[], (q) => q, SEARCH_TABS_MAX) as DeviceDataValues[K]
    case 'readMarkers':
      return mergeReadMarkers(local as Record<string, SyncedReadMarker>, remote as Record<string, SyncedReadMarker>) as DeviceDataValues[K]
    case 'deck':
      // デッキの列は並び順ごとの設定なので混ぜない。サーバーにあればそれを使う
      return (isEmpty(remote) ? local : remote) as DeviceDataValues[K]
    default:
      return { ...(remote as object), ...(local as object) } as DeviceDataValues[K]
  }
}

// ---- 比較 ----

/** キーを並べ替えた JSON (同じ内容なら同じ文字列になる) */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** 短いハッシュ (内容そのものを状態として保存しないため) */
export function hashOf(value: unknown): string {
  const str = stableStringify(value)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

// ---- サーバーとの同期 ----

interface RemoteEntry<K extends DeviceSyncCategory = DeviceSyncCategory> {
  updatedAt: string
  data: DeviceDataValues[K]
}

/** スペースのレコードを読み、検証する。形が違えば null */
export function parseRemoteRecord<K extends DeviceSyncCategory>(category: K, value: unknown, owner: string): RemoteEntry<K> | null {
  if (!isRecord(value) || value.category !== category) return null
  const updatedAt = isoOrNull(value.updatedAt)
  if (!updatedAt) return null
  const data = sanitizeCategory(category, value.data, owner)
  return data ? { updatedAt, data } : null
}

export function buildRecord<K extends DeviceSyncCategory>(category: K, data: DeviceDataValues[K], updatedAt: string) {
  return { version: VERSION, category, updatedAt, data }
}

const byteLength = (s: string) => new TextEncoder().encode(s).length

export interface DeviceSyncResult {
  /** サーバーの内容を取り込んだカテゴリ */
  pulled: DeviceSyncCategory[]
  /** サーバーに保存したカテゴリ */
  pushed: DeviceSyncCategory[]
  /** 大きすぎて保存しなかったカテゴリ */
  tooLarge: DeviceSyncCategory[]
  /** 途中でアカウントが切り替わるなどして止めた */
  aborted: boolean
}

export type Decision = 'none' | 'pull' | 'push' | 'merge'

/**
 * カテゴリごとに、どちらを使うか決める。
 * - m: 前回の同期の状態 (初めてなら undefined)
 * - localHash: いまの端末の内容のハッシュ
 */
export function decide(
  category: DeviceSyncCategory,
  m: DeviceSyncMeta | undefined,
  localHash: string,
  localEmpty: boolean,
  remote: { updatedAt: string } | null,
): Decision {
  if (!remote) {
    // サーバーにない: 端末にあれば保存する (前回と同じ空なら何もしない)
    if (localEmpty) return m && m.hash !== localHash ? 'push' : 'none'
    return m && m.hash === localHash && m.remoteAt === null ? 'none' : 'push'
  }
  if (!m) return localEmpty ? 'pull' : 'merge'
  const dirty = m.hash !== localHash
  const remoteChanged = m.remoteAt !== remote.updatedAt
  // 既読位置は、サーバーが変わっていれば必ず合わせる (進んだほうを使う)
  if (category === 'readMarkers' && remoteChanged) return 'merge'
  if (!dirty) return remoteChanged ? 'pull' : 'none'
  if (!remoteChanged) return 'push'
  // 両方で変わった
  // 後勝ち: 端末で変えた日時が分からない (同期をオフにしていた間の変更など) ときはサーバーを使う
  return timeOf(m.changedAt) > timeOf(remote.updatedAt) ? 'push' : 'pull'
}

/** 端末のデータが前回の同期から変わったか (サーバーから取り込んだだけなら false) */
export function hasLocalChanges(did: string): boolean {
  const meta = useDeviceSyncStore().meta[did]
  if (!meta) return true
  return DEVICE_SYNC_CATEGORIES.some((c) => meta[c]?.hash !== hashOf(readLocal(c, did)))
}

/** 端末のデータが前回の同期から変わったカテゴリに、変えた日時を付ける (同時に変えたときの後勝ちに使う) */
export function markLocalChanges(did: string, now = new Date().toISOString()): void {
  const store = useDeviceSyncStore()
  const meta = store.meta[did]
  if (!meta) return
  for (const category of DEVICE_SYNC_CATEGORIES) {
    const m = meta[category]
    if (m && !m.changedAt && m.hash !== hashOf(readLocal(category, did))) m.changedAt = now
  }
}

/**
 * そのアカウントの端末のデータを、自分だけのスペースと同期する。
 * isCurrent が false になったら (アカウントを切り替えたなど)、端末にもサーバーにも書かずに止める。
 */
export async function syncDeviceData(
  agent: Agent,
  did: string,
  isCurrent: () => boolean = () => true,
  now: () => string = () => new Date().toISOString(),
): Promise<DeviceSyncResult> {
  const result: DeviceSyncResult = { pulled: [], pushed: [], tooLarge: [], aborted: false }
  const abort = () => ((result.aborted = true), result)
  if (!isCurrent()) return abort()
  const records = await listOwnSpaceRecords(agent, did, personalSpaceRef(did), DEVICE_DATA_COLLECTION, 50)
  if (!isCurrent()) return abort()

  const store = useDeviceSyncStore()
  const meta: Record<string, DeviceSyncMeta> = { ...(store.meta[did] ?? {}) }
  const pushes: { category: DeviceSyncCategory; data: unknown; remoteAt: string | null }[] = []

  for (const category of DEVICE_SYNC_CATEGORIES) {
    const local = readLocal(category, did)
    const localHash = hashOf(local)
    const raw = records.find((r) => r.rkey === category)?.value
    const remote = raw === undefined ? null : parseRemoteRecord(category, raw, did)
    const m = meta[category]
    let value: unknown = local
    let decision = decide(category, m, localHash, isEmpty(local), remote)
    if (decision === 'merge' && remote) {
      // 初めての同期、または既読位置 (いつも進んだほうを使う)
      value = firstMerge(category, local, remote.data)
      if (hashOf(value) !== localHash) {
        writeLocal(category, did, value as never)
        result.pulled.push(category)
      }
      decision = hashOf(value) === hashOf(remote.data) ? 'none' : 'push'
    } else if (decision === 'pull' && remote) {
      value = remote.data
      writeLocal(category, did, remote.data)
      result.pulled.push(category)
    }
    if (decision === 'push') {
      pushes.push({ category, data: value, remoteAt: remote?.updatedAt ?? null })
    } else {
      meta[category] = { hash: hashOf(value), remoteAt: remote?.updatedAt ?? null, changedAt: null }
    }
  }
  store.meta = { ...store.meta, [did]: meta }

  if (pushes.length) {
    const space = await ensurePersonalSpace(agent, did)
    for (let i = 0; i < pushes.length; i++) {
      const { category, data } = pushes[i]!
      if (!isCurrent()) {
        markPending(did, pushes.slice(i), now())
        return abort()
      }
      const updatedAt = now()
      const record = buildRecord(category, data as never, updatedAt)
      if (byteLength(JSON.stringify(record)) > MAX_RECORD_BYTES) {
        result.tooLarge.push(category)
        markPending(did, [pushes[i]!], now())
        continue
      }
      try {
        await putOwnSpaceRecord(agent, did, space, DEVICE_DATA_COLLECTION, category, record)
      } catch (e) {
        markPending(did, pushes.slice(i), now())
        throw e
      }
      store.meta[did] = { ...store.meta[did], [category]: { hash: hashOf(data), remoteAt: updatedAt, changedAt: null } }
      result.pushed.push(category)
    }
  }
  store.syncedAt = { ...store.syncedAt, [did]: now() }
  return result
}

/** 保存できなかったカテゴリを「まだ一致していない」にする (次の同期で保存し直す) */
function markPending(did: string, items: { category: DeviceSyncCategory; remoteAt: string | null }[], at: string) {
  const store = useDeviceSyncStore()
  const meta = { ...(store.meta[did] ?? {}) }
  for (const { category, remoteAt } of items) {
    meta[category] = { hash: 'pending', remoteAt, changedAt: meta[category]?.changedAt ?? at }
  }
  store.meta = { ...store.meta, [did]: meta }
}

// ---- 自動の同期 ----

/** 自動の同期で最後に起きたエラー (成功したら null)。画面で、スペースが使えない理由を出すのに使う */
export const deviceSyncError = ref<unknown>(null)
/** 最後の同期で大きすぎて保存しなかったカテゴリ */
export const deviceSyncTooLarge = ref<DeviceSyncCategory[]>([])
/** 同期中か */
export const deviceSyncBusy = ref(false)

/** 端末のデータのスナップショット (DID + 内容のハッシュ)。変わったら保存する */
export function deviceSnapshot(did: string): string {
  return `${did}\n${hashOf(DEVICE_SYNC_CATEGORIES.map((c) => readLocal(c, did)))}`
}

let running: Promise<void> | null = null
let again = false

/** いま表示中のアカウントで同期する (同期中なら、終わってからもう一度) */
export async function syncActiveAccount(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      do {
        again = false
        await runOnce()
      } while (again)
    } finally {
      running = null
    }
  })()
  return running
}

async function runOnce(): Promise<void> {
  const accounts = useAccountsStore()
  const bsky = useBskyStore()
  const settings = useSettingsStore()
  const did = accounts.activeDid
  if (!did || !settings.features.spaceDeviceSync || !hasAgent() || bsky.userDid !== did) return
  const agent = useAgent()
  const isCurrent = () =>
    settings.features.spaceDeviceSync && accounts.activeDid === did && bsky.userDid === did && hasAgent() && useAgent() === agent
  deviceSyncBusy.value = true
  try {
    const result = await syncDeviceData(agent, did, isCurrent)
    if (!result.aborted) {
      deviceSyncTooLarge.value = result.tooLarge
      deviceSyncError.value = null
    }
  } catch (e) {
    deviceSyncError.value = e
    console.warn('Failed to sync device data', e)
  } finally {
    deviceSyncBusy.value = false
  }
}

/**
 * features.spaceDeviceSync がオンのとき、ログイン時に読み込み、端末のデータを変えたら少し待って保存する。
 * App.vue で一度だけ呼ぶ。
 */
export function useDeviceDataSync(debounce = 2000) {
  const accounts = useAccountsStore()
  const bsky = useBskyStore()
  const settings = useSettingsStore()

  // ログイン・アカウントの切り替え (preferences を読み込んだ後)・機能をオンにしたときに同期する
  watch(
    () => [bsky.userDid, settings.features.spaceDeviceSync] as const,
    ([did, on]) => {
      deviceSyncError.value = null
      deviceSyncTooLarge.value = []
      if (did && on) void syncActiveAccount()
    },
    { immediate: true },
  )

  // 端末のデータを変えたら少し待ってから保存する (値は「DID + 内容のハッシュ」)
  watchDebounced(
    () => {
      const did = accounts.activeDid
      return did && settings.features.spaceDeviceSync ? deviceSnapshot(did) : ''
    },
    (value, before) => {
      const did = accounts.activeDid
      if (!did || !value || !before || bsky.userDid !== did) return
      // アカウントを切り替えただけの場合は保存しない (切り替え先はログイン時に同期する)
      if (value.split('\n')[0] !== before.split('\n')[0]) return
      // サーバーから取り込んで変わっただけなら保存しない
      if (!hasLocalChanges(did)) return
      markLocalChanges(did)
      void syncActiveAccount()
    },
    { debounce },
  )
}
