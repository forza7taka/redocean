/**
 * 旧バージョン (〜0.1.x) が保存していたデータの移行と削除。
 *
 * 旧バージョンは Bluesky のアプリパスワードを localStorage の `passwords` や
 * `redocean.users[].password` に平文で保存していたため、起動時に必ず消去する。
 * 色・投稿言語・通知設定などパスワード以外の設定は新しい形式に引き継ぐ。
 */
import type { useAccountsStore } from '@/stores/accounts'
import type { useSettingsStore } from '@/stores/settings'
import type { Account, AccountPrefs, Handed } from '@/types'

type KeyValueStorage = Pick<Storage, 'getItem' | 'removeItem'>

interface LegacyUser {
  did?: unknown
  handle?: unknown
  server?: unknown
  avatar?: unknown
  color?: unknown
  langs?: unknown
  push?: Record<string, boolean | undefined>
}

interface LegacySettings {
  users?: unknown
  handed?: unknown
  translationApiKey?: unknown
  translationLang?: unknown
}

export interface ExtractedLegacy {
  accounts: Account[]
  accountPrefs: Record<string, AccountPrefs>
  app: { handed: Handed; translation: { apiKey: string; targetLang: string } }
}

const LEGACY_LOCAL_KEYS = ['passwords', 'redocean', 'settings', 'userSettings', 'logins', 'inviteRemarks']
const LEGACY_SESSION_KEYS = ['vuex']

function readJson(storage: KeyValueStorage, key: string): unknown {
  try {
    const raw = storage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/** 旧設定からパスワード以外の引き継ぐ値だけを取り出す */
export function extractLegacySettings(value: unknown): ExtractedLegacy | null {
  if (!value || typeof value !== 'object') return null
  const legacy = value as LegacySettings
  const users: LegacyUser[] = Array.isArray(legacy.users) ? legacy.users : []
  const accounts: Account[] = []
  const accountPrefs: Record<string, AccountPrefs> = {}
  for (const u of users) {
    if (!u || typeof u.did !== 'string' || !u.did.startsWith('did:')) continue
    accounts.push({
      did: u.did,
      handle: typeof u.handle === 'string' ? u.handle : u.did,
      service: typeof u.server === 'string' && /^https:\/\//.test(u.server) ? u.server : 'https://bsky.social',
      avatar: typeof u.avatar === 'string' ? u.avatar : undefined,
    })
    const push = u.push ?? {}
    accountPrefs[u.did] = {
      color: typeof u.color === 'string' ? u.color : null,
      postLangs: Array.isArray(u.langs) ? u.langs.filter((l): l is string => typeof l === 'string' && l !== '').slice(0, 3) : [],
      push: {
        enable: Boolean(push.enable),
        follow: push.enableFollowed ?? true,
        repost: push.enableReposted ?? true,
        reply: push.enableReplied ?? true,
        like: push.enableLiked ?? true,
        mention: push.enableMention ?? true,
        quote: true,
      },
    }
  }
  return {
    accounts,
    accountPrefs,
    app: {
      handed: legacy.handed === false ? 'left' : 'right',
      translation: {
        apiKey: typeof legacy.translationApiKey === 'string' ? legacy.translationApiKey : '',
        targetLang: typeof legacy.translationLang === 'string' && legacy.translationLang ? legacy.translationLang : 'ja',
      },
    },
  }
}

/** 旧データを読み出して返し、パスワードを含む旧キーをすべて削除する */
export function purgeLegacyStorage(
  local: KeyValueStorage = window.localStorage,
  session: KeyValueStorage = window.sessionStorage,
): ExtractedLegacy | null {
  let extracted: ExtractedLegacy | null = null
  try {
    extracted = extractLegacySettings(readJson(local, 'redocean'))
    for (const key of LEGACY_LOCAL_KEYS) local.removeItem(key)
    for (const key of LEGACY_SESSION_KEYS) session.removeItem(key)
  } catch {
    // ストレージが使えない環境では何もしない
  }
  return extracted
}

/** Pinia ストアへ旧設定を反映する (新しい設定が既にある項目は上書きしない) */
export function migrateLegacy({
  accounts,
  settings,
}: {
  accounts: ReturnType<typeof useAccountsStore>
  settings: ReturnType<typeof useSettingsStore>
}): void {
  const legacy = purgeLegacyStorage()
  if (!legacy) return
  for (const a of legacy.accounts) {
    if (!accounts.accounts.some((x) => x.did === a.did)) accounts.upsertAccount(a)
  }
  for (const [did, prefs] of Object.entries(legacy.accountPrefs)) {
    if (!settings.accountPrefs[did]) settings.accountPrefs[did] = prefs
  }
  if (!settings.translation.apiKey && legacy.app.translation.apiKey) {
    settings.translation = legacy.app.translation
    settings.handed = legacy.app.handed
  }
}
