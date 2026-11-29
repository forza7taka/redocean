import type { Router } from 'vue-router'
import { handleAppOAuthCallback } from '@/lib/agent'
import { bootstrap } from '@/lib/bootstrap'
import { isUnknownOAuthState, parseAppCallbackUrl } from '@/lib/oauth-env'
import { activateAccount } from '@/lib/session'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { syncReminders } from '@/lib/reminders'
import type { ReminderTexts } from '@/lib/reminders'

/**
 * Android アプリ版だけの処理 (#137・#138)。main.ts から IS_ANDROID_APP のときだけ動的に読み込む。
 * - OAuth: 外部のブラウザでのログイン後、独自スキーム (org.forza7.redocean:/callback) でアプリに戻ってきた応答を処理する。
 * - 通知: 通知を押したら通知の画面を開く。
 */
export async function setupAndroidApp(router: Router, onError: (e: unknown) => void, texts: ReminderTexts): Promise<void> {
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
    let result: { did: string; redirect: string }
    try {
      // 起動処理 (保存済みのセッションの再開) が終わってから、新しいアカウントに切り替える
      await bootstrap()
      result = await handleAppOAuthCallback(params)
    } catch (e) {
      // 処理済み (アプリの再起動で同じ戻りの URL がもう一度届いた) か、この端末で始めていない応答は何もしない
      if (isUnknownOAuthState(e)) return
      onError(e)
      return
    }
    try {
      await activateAccount(result.did)
    } catch (e) {
      // ログイン自体は成功している。設定の読み込みは画面遷移時に再試行する (ブラウザ版の bootstrap と同じ)
      console.warn('Failed to load preferences after OAuth', e)
      useBskyStore().reset()
      useAccountsStore().setActive(result.did)
    }
    await router.replace(result.redirect)
  }

  await App.addListener('appUrlOpen', ({ url }) => void onAppUrl(url))
  // アプリが終了していた場合は、戻りの URL で起動する
  const launch = await App.getLaunchUrl()
  if (launch?.url) void onAppUrl(launch.url)

  // 予約投稿の通知を、予約の一覧とそろえる (強制停止で Android が消した予約を戻す、など。#146)
  void bootstrap().then(() => syncReminders(texts))
  // 前面に戻ったときもそろえる (予約投稿の設定を変えたとき・ログアウトしたとき)
  await App.addListener('resume', () => void syncReminders(texts))

  await LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    // 予約投稿の通知は、アプリが開けば投稿されるので画面は変えない。それ以外は通知の画面を開く
    if (notification.extra?.kind === 'scheduled') return
    void router.push({ name: 'notification' })
  })
}
