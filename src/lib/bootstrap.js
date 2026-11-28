import { resume } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'

let ready = null

/** 起動時に一度だけ: アクティブアカウントのセッションを再開し、preferences を読み込む */
export function bootstrap() {
  if (!ready) {
    ready = (async () => {
      const accounts = useAccountsStore()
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
