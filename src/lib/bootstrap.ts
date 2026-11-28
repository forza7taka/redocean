import { resume } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { migrateLegacy } from '@/lib/legacyMigration'

let ready: Promise<void> | null = null

/** 起動時に一度だけ: アクティブアカウントのセッションを再開し、preferences を読み込む */
export function bootstrap(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const accounts = useAccountsStore()
      // 旧バージョンが平文で保存したパスワードを削除し、設定だけを引き継ぐ
      migrateLegacy({ accounts, settings: useSettingsStore() })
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
