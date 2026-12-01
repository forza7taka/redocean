import { ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { hasAgent, useAgent } from '@/lib/agent'
import { asError } from '@/types'
import type { AppLocale, Handed, PushPrefs } from '@/types'
import { isAppLocale } from '@/lang/locales'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { SPACE_FEATURES, useSettingsStore } from '@/stores/settings'
import {
  PERSONAL_COLLECTIONS,
  deleteOwnSpaceRecord,
  ensurePersonalSpace,
  getOwnSpaceRecord,
  personalSpaceRef,
  putOwnSpaceRecord,
} from '@/lib/space'

/**
 * redocean の設定を Bluesky のアカウント (自分のリポジトリ) に保存するレコード。
 * 他の端末でログインしたときに読み込んで同じ設定にする。
 *
 * 保存先は 2 通り (#217):
 * - 公開のレコード (従来): 自分の repo の org.forza7.redocean.settings / self。誰でも読める。
 * - 自分だけのスペース (features.spaceSync がオン): 同じコレクション・rkey を、スペースの中にも置く。
 *   本人と許可したアプリだけが読める (暗号化ではない)。ユーザーの判断で、公開のレコードにも書き続ける
 *   (スペースが使えなくなっても、公開の同期で引き継げるように)。
 *
 * どちらの場合も、翻訳の API キーや端末ごとの状態 (通知の許可・動画の音量など) は含めない。
 */
export const SYNC_COLLECTION = 'org.forza7.redocean.settings'
const RKEY = 'self'
const VERSION = 1

export interface SyncedSettings {
  $type: typeof SYNC_COLLECTION
  version: number
  updatedAt: string
  app: {
    handed: Handed
    locale: AppLocale | null
    translationTargetLang: string
    display: Record<string, boolean>
    features: Record<string, boolean>
  }
  account: {
    color: string | null
    postLangs: string[]
    /** 通知の種類 (通知を受け取るかどうか自体は端末ごとに許可が必要なため含めない) */
    push: Omit<PushPrefs, 'enable'>
  }
}

/** 現在の設定から同期する内容を作る */
export function buildSyncedSettings(did: string, updatedAt = new Date().toISOString()): SyncedSettings {
  const settings = useSettingsStore()
  const prefs = settings.prefsFor(did)
  // 通知を受け取るかどうか (enable) は端末ごとに許可が必要なため同期しない
  const push = { ...prefs.push } as Partial<PushPrefs>
  delete push.enable
  return {
    $type: SYNC_COLLECTION,
    version: VERSION,
    updatedAt,
    app: {
      handed: settings.handed,
      locale: settings.locale,
      translationTargetLang: settings.translation.targetLang,
      display: { ...settings.display },
      // スペースを使う機能 (#217〜#221) のオン / オフは入れない。公開のレコードから「親しい友だち」「グループ」を
      // 使っていることが分からないように (レビューの指摘)。端末ごとに権限の同意も要るため、端末ごとに決める
      features: Object.fromEntries(Object.entries(settings.features).filter(([k]) => !(SPACE_FEATURES as readonly string[]).includes(k))),
    },
    account: { color: prefs.color, postLangs: [...prefs.postLangs], push: push as Omit<PushPrefs, 'enable'> },
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 既知の項目だけを、型を確かめてから取り込む (知らない項目・型の違う値は無視する) */
function pickBooleans(target: Record<string, boolean>, source: unknown) {
  if (!isRecord(source)) return
  for (const key of Object.keys(target)) {
    if (typeof source[key] === 'boolean') target[key] = source[key]
  }
}

/** 同期した内容 (サーバのレコードや書き出したファイル) を設定に反映する */
export function applySyncedSettings(did: string, data: unknown): boolean {
  if (!isRecord(data)) return false
  const settings = useSettingsStore()
  const app = data.app
  if (isRecord(app)) {
    if (app.handed === 'left' || app.handed === 'right') settings.handed = app.handed
    if (app.locale === null || isAppLocale(app.locale)) settings.locale = app.locale
    if (typeof app.translationTargetLang === 'string' && /^[a-zA-Z-]{2,10}$/.test(app.translationTargetLang)) {
      settings.translation.targetLang = app.translationTargetLang
    }
    pickBooleans(settings.display, app.display)
    // スペースを使う機能のオン / オフは取り込まない (端末ごとに決める。以前の版が保存したものも無視する)
    if (isRecord(app.features)) {
      const features = { ...app.features }
      for (const k of SPACE_FEATURES) delete features[k]
      pickBooleans(settings.features, features)
    }
  }
  const account = data.account
  if (isRecord(account)) {
    const current = settings.prefsFor(did)
    const push = { ...current.push }
    pickBooleans(push as unknown as Record<string, boolean>, account.push)
    push.enable = current.push.enable
    settings.updateAccountPrefs(did, {
      color: typeof account.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(account.color) ? account.color : current.color,
      postLangs: Array.isArray(account.postLangs)
        ? account.postLangs.filter((l): l is string => typeof l === 'string').slice(0, 3)
        : current.postLangs,
      push,
    })
  }
  return true
}

/** スペースに保存するか (#217) */
export const usesSpace = () => useSettingsStore().features.spaceSync

/** 公開のレコードを読む (なければ null) */
async function fetchPublic(did: string): Promise<SyncedSettings | null> {
  try {
    const { data } = await useAgent().com.atproto.repo.getRecord({ repo: did, collection: SYNC_COLLECTION, rkey: RKEY })
    return data.value as unknown as SyncedSettings
  } catch (e) {
    const err = asError(e)
    if (err.error === 'RecordNotFound' || err.status === 400 || err.status === 404) return null
    throw e
  }
}

/** 公開のレコードを消す (なくてもよい) */
async function deletePublic(did: string): Promise<void> {
  try {
    await useAgent().com.atproto.repo.deleteRecord({ repo: did, collection: SYNC_COLLECTION, rkey: RKEY })
  } catch (e) {
    if (asError(e).error !== 'RecordNotFound') throw e
  }
}

const updatedAtOf = (v: SyncedSettings | null) => (v && typeof v.updatedAt === 'string' ? v.updatedAt : '')

/**
 * サーバに保存した設定を取得する (なければ null)。
 * スペースにも保存する設定のときは、スペースと公開のレコードのうち新しいほうを返す
 * (スペースが使えない端末・公開だけに保存していた頃の端末で変えた設定も取り込む)。
 */
export async function fetchRemote(did: string): Promise<SyncedSettings | null> {
  if (!usesSpace()) return fetchPublic(did)
  const [spaceResult, inPublic] = await Promise.all([
    (getOwnSpaceRecord(useAgent(), did, personalSpaceRef(did), PERSONAL_COLLECTIONS.settings, RKEY) as Promise<SyncedSettings | null>).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
    fetchPublic(did),
  ])
  // スペースを読めなくても、公開のレコードは取り込む (公開にも保存し続けるのは、スペースが使えなくなっても
  // 引き継げるようにするため。いじわるテストの指摘)。読めなかった理由は自動の同期のエラーとして画面に出す
  if (!spaceResult.ok) {
    autoSyncError.value = spaceResult.error
    return inPublic
  }
  const inSpace = spaceResult.value
  if (!inSpace) return inPublic
  if (!inPublic) return inSpace
  return updatedAtOf(inPublic) > updatedAtOf(inSpace) ? inPublic : inSpace
}

export async function pushRemote(did: string): Promise<string> {
  const record = buildSyncedSettings(did)
  const agent = useAgent()
  // 公開のレコードには、スペースにも保存する設定のときも書く (ユーザーの判断。スペースが使えなくなっても引き継げる)
  await agent.com.atproto.repo.putRecord({
    repo: did,
    collection: SYNC_COLLECTION,
    rkey: RKEY,
    record: record as unknown as Record<string, unknown>,
    // 独自のレコードなので lexicon による検証はしない
    validate: false,
  })
  useSettingsStore().sync[did] = { enabled: true, syncedAt: record.updatedAt }
  lastSynced = snapshot(did)
  if (usesSpace()) {
    // スペースに保存できなければ、理由の分かるエラーを投げる (公開のほうは保存済み)
    const space = await ensurePersonalSpace(agent, did)
    await putOwnSpaceRecord(agent, did, space, PERSONAL_COLLECTIONS.settings, RKEY, record as unknown as Record<string, unknown>)
  }
  return record.updatedAt
}

/** サーバに保存した設定を消す (スペースに保存する設定のときは、スペースと公開のレコードの両方) */
export async function deleteRemote(did: string): Promise<void> {
  if (usesSpace()) {
    await deleteOwnSpaceRecord(useAgent(), did, personalSpaceRef(did), PERSONAL_COLLECTIONS.settings, RKEY)
  }
  await deletePublic(did)
}

/** 自動の同期で最後に起きたエラー (成功したら null)。設定の画面で、スペースが使えない理由を出すのに使う (#217) */
export const autoSyncError = ref<unknown>(null)

/** 最後にサーバと一致させた内容 (「DID + 同期する内容」)。これと同じなら保存しない */
let lastSynced = ''
const snapshot = (did: string) => `${did}\n${JSON.stringify(buildSyncedSettings(did, ''))}`

/** サーバの設定を読み込んで反映する */
export async function pullRemote(did: string): Promise<boolean> {
  const remote = await fetchRemote(did)
  if (!remote) return false
  applySyncedSettings(did, remote)
  lastSynced = snapshot(did)
  useSettingsStore().sync[did] = { enabled: true, syncedAt: typeof remote.updatedAt === 'string' ? remote.updatedAt : null }
  return true
}

/**
 * 同期が有効なアカウントで、ログイン時にサーバの設定を読み込み、設定を変えたら保存する。
 * App.vue で一度だけ呼ぶ。
 */
export function useSettingsSync() {
  const settings = useSettingsStore()
  const accounts = useAccountsStore()
  const bsky = useBskyStore()
  const enabledFor = (did: string | null) => Boolean(did && settings.sync[did]?.enabled)

  // ログイン・アカウント切り替えで preferences を読み込んだ後に、サーバの設定を取り込む
  watch(
    () => bsky.userDid,
    async (did) => {
      if (!did || !enabledFor(did) || !hasAgent()) return
      try {
        // 先に消しておく (fetchRemote がスペースを読めなかった理由をここに入れる)
        autoSyncError.value = null
        const remote = await fetchRemote(did)
        const local = settings.sync[did]?.syncedAt ?? ''
        if (!remote) await pushRemote(did)
        else if (String(remote.updatedAt ?? '') > local) await pullRemote(did)
      } catch (e) {
        autoSyncError.value = e
        console.warn('Failed to sync settings', e)
      }
    },
    { immediate: true },
  )

  // 設定を変えたら少し待ってから保存する (値は「DID + 同期する内容」)
  watchDebounced(
    () => {
      const did = accounts.activeDid
      return did ? snapshot(did) : ''
    },
    async (value, before) => {
      const did = accounts.activeDid
      if (!did || !value || !before || value === lastSynced || !enabledFor(did) || !hasAgent() || bsky.userDid !== did) return
      // アカウントを切り替えただけの場合は保存しない (切り替え先の設定はログイン時に読み込む)
      if (value.split('\n')[0] !== before.split('\n')[0]) return
      try {
        await pushRemote(did)
        autoSyncError.value = null
      } catch (e) {
        autoSyncError.value = e
        console.warn('Failed to save settings', e)
      }
    },
    { debounce: 2000 },
  )
}

/** 設定をファイルに書き出す (翻訳の API キーは含めない) */
export function exportSettingsFile(did: string) {
  const blob = new Blob([JSON.stringify(buildSyncedSettings(did), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `redocean-settings-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 書き出したファイルを読み込んで反映する */
export async function importSettingsFile(did: string, file: File): Promise<boolean> {
  if (file.size > 100_000) return false
  try {
    const data = JSON.parse(await file.text())
    if (!isRecord(data) || data.$type !== SYNC_COLLECTION) return false
    return applySyncedSettings(did, data)
  } catch {
    return false
  }
}
