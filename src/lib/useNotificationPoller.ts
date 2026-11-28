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

  async function notify() {
    const prefs = settings.prefsFor(accounts.activeDid).push
    const { data } = await useAgent().listNotifications({ limit: 20 })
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
    try {
      const before = bsky.unreadCount
      const count = await bsky.refreshUnreadCount()
      if (count > before || !primed) await notify()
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
