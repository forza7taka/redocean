import { watch } from 'vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useAgent, hasAgent } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import type { PushPrefs } from '@/types'

type PushReason = Exclude<keyof PushPrefs, 'enable'>
const PUSH_REASONS: readonly string[] = ['follow', 'like', 'repost', 'reply', 'mention', 'quote'] satisfies PushReason[]

function isPushReason(reason: string): reason is PushReason {
  return PUSH_REASONS.includes(reason)
}

/** 未読数を定期取得し、設定に応じてブラウザ通知を出す */
export function useNotificationPoller(interval = 30_000) {
  const { t } = useI18n()
  const accounts = useAccountsStore()
  const bsky = useBskyStore()
  const settings = useSettingsStore()
  const visibility = useDocumentVisibility()
  const notified = new Set<string>()
  /** アカウントごとの初回確認では、既存の未読をまとめて通知しない */
  let primed = false

  async function notify(did: string | null) {
    const prefs = settings.prefsFor(did).push
    const { data } = await useAgent().listNotifications({ limit: 20 })
    if (did !== accounts.activeDid) return
    const firstRun = !primed
    primed = true
    for (const n of data.notifications) {
      if (n.isRead || notified.has(n.uri)) continue
      notified.add(n.uri)
      if (firstRun) continue
      if (!prefs.enable || !('Notification' in window) || Notification.permission !== 'granted') continue
      if (!isPushReason(n.reason) || !prefs[n.reason]) continue
      const name = n.author.displayName || n.author.handle
      const notification = new Notification('redocean', {
        body: `${name} ${t(`notification.reasons.${n.reason}`)}`,
        icon: n.author.avatar || '/favicon.ico',
        tag: n.uri,
      })
      notification.onclick = () => {
        window.focus()
        notification.close()
      }
    }
  }

  async function tick() {
    if (!accounts.isLoggedIn || !hasAgent()) return
    // 起動時に preferences を取得できなかった場合はここでも再試行する (モデレーションに必須)
    if (!bsky.prefs) await bsky.loadPreferences().catch(() => undefined)
    const did = accounts.activeDid
    try {
      const before = bsky.unreadCount
      const count = await bsky.refreshUnreadCount()
      // DM の未読数 (取得できなくても通知の確認は続ける)
      if (settings.features.chat) bsky.refreshChatUnread()
      // 取得中にアカウントが切り替わった場合は結果を使わない
      if (did !== accounts.activeDid) return
      if (count > before || !primed) await notify(did)
    } catch {
      // ネットワークエラー等は次回再試行
    }
  }

  useIntervalFn(tick, interval, { immediateCallback: true })
  watch(visibility, (v) => v === 'visible' && tick())
  watch(
    () => accounts.activeDid,
    () => {
      notified.clear()
      primed = false
      tick()
    },
  )
}
