import type { Router } from 'vue-router'
import { handleAppOAuthCallback } from '@/lib/agent'
import { bootstrap } from '@/lib/bootstrap'
import { parseAppCallbackUrl } from '@/lib/oauth-env'
import { activateAccount } from '@/lib/session'

/**
 * Android アプリ版だけの処理 (#137・#138)。main.ts から IS_ANDROID_APP のときだけ動的に読み込む。
 * - OAuth: 外部のブラウザでのログイン後、独自スキーム (org.forza7.redocean:/callback) でアプリに戻ってきた応答を処理する。
 * - 通知: 通知を押したら通知の画面を開く。
 */
export async function setupAndroidApp(router: Router, onError: (e: unknown) => void): Promise<void> {
  const [{ App }, { Browser }, { LocalNotifications }] = await Promise.all([
    import('@capacitor/app'),
    import('@capacitor/browser'),
    import('@capacitor/local-notifications'),
  ])

  /** 処理済みの応答 (起動時の URL と appUrlOpen で同じ応答が 2 回届いても 1 回だけ処理する) */
  const handled = new Set<string>()

  async function onAppUrl(url: string) {
    const params = parseAppCallbackUrl(url)
    if (!params) return
    const state = params.get('state') ?? ''
    if (handled.has(state)) return
    handled.add(state)
    await Browser.close().catch(() => undefined)
    try {
      // 起動処理 (保存済みのセッションの再開) が終わってから、新しいアカウントに切り替える
      await bootstrap()
      const { did, redirect } = await handleAppOAuthCallback(params)
      await activateAccount(did)
      await router.replace(redirect)
    } catch (e) {
      onError(e)
    }
  }

  await App.addListener('appUrlOpen', ({ url }) => void onAppUrl(url))
  // アプリが終了していた場合は、戻りの URL で起動する
  const launch = await App.getLaunchUrl()
  if (launch?.url) void onAppUrl(launch.url)

  await LocalNotifications.addListener('localNotificationActionPerformed', () => {
    void router.push({ name: 'notification' })
  })
}
