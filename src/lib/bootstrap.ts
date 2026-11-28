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

/** 起動時に OAuth の戻り (成功・失敗) を処理した。URL の #code= / #error= を消す必要がある */
let oauthCallbackHandled = false

export function takeOAuthCallbackHandled(): boolean {
  const v = oauthCallbackHandled
  oauthCallbackHandled = false
  return v
}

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
      let result: Awaited<ReturnType<typeof handleOAuthCallback>> = null
      try {
        result = await handleOAuthCallback()
      } catch (e) {
        console.warn('OAuth callback failed', e)
        oauthError = e instanceof Error ? e.message : String(e)
        // 失敗した戻りの URL (#error=...) は router が最初の遷移で取り除く
        oauthCallbackHandled = true
      }
      if (result) {
        oauthCallbackHandled = true
        oauthRedirect = result.redirect
        try {
          await activateAccount(result.did)
        } catch (e) {
          // ログイン自体は成功している。設定の読み込みは画面遷移時に再試行する
          console.warn('Failed to load preferences after OAuth', e)
          useBskyStore().reset()
          accounts.setActive(result.did)
        }
        return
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
