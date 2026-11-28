import { handleOAuthCallback, resume } from '@/lib/agent'
import { activateAccount } from '@/lib/session'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { migrateLegacy } from '@/lib/legacyMigration'

let ready: Promise<void> | null = null

/** OAuth の認可画面から戻ってきたときに開く画面 (router が一度だけ使う) */
export let oauthRedirect: string | null = null
/** OAuth のログインが失敗・中止されたときのメッセージ (ログイン画面に出す) */
export let oauthError: string | null = null

export function takeOAuthRedirect(): string | null {
  const r = oauthRedirect
  oauthRedirect = null
  return r
}

export function takeOAuthError(): string | null {
  const e = oauthError
  oauthError = null
  return e
}

/** 起動時に一度だけ: アクティブアカウントのセッションを再開し、preferences を読み込む */
export function bootstrap(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const accounts = useAccountsStore()
      // 旧バージョンが平文で保存したパスワードを削除し、設定だけを引き継ぐ
      migrateLegacy({ accounts, settings: useSettingsStore() })
      // OAuth の認可画面から戻ってきた場合は、そのアカウントでログインする
      try {
        const result = await handleOAuthCallback()
        if (result) {
          await activateAccount(result.did)
          oauthRedirect = result.redirect
          return
        }
      } catch (e) {
        console.warn('OAuth callback failed', e)
        oauthError = e instanceof Error ? e.message : String(e)
        // 失敗した戻りの URL (#error=...) は残さない
        window.history.replaceState(null, '', window.location.pathname)
      }
      if (!accounts.activeDid) return
      try {
        const agent = await resume(accounts.activeDid)
        if (agent) await useBskyStore().loadPreferences()
      } catch (e) {
        console.warn('Failed to resume session', e)
      }
    })()
  }
  return ready
}
