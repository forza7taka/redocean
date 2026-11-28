import { watch } from 'vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useAgent, hasAgent } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'

const PUSH_REASON_KEYS = { follow: 'follow', like: 'like', repost: 'repost', reply: 'reply', mention: 'mention', quote: 'quote' }

/** 未読数を定期取得し、設定に応じてブラウザ通知を出す */
export function useNotificationPoller(interval = 30_000) {
  const { t } = useI18n()
  const accounts = useAccountsStore()
  const bsky = useBskyStore()
  const settings = useSettingsStore()
  const visibility = useDocumentVisibility()
  const notified = new Set()

  async function notify() {
    const prefs = settings.prefsFor(accounts.activeDid).push
    if (!prefs.enable || !('Notification' in window) || Notification.permission !== 'granted') return
    const { data } = await useAgent().listNotifications({ limit: 20 })
    for (const n of data.notifications) {
      if (n.isRead || notified.has(n.uri)) continue
      notified.add(n.uri)
      const key = PUSH_REASON_KEYS[n.reason]
      if (!key || !prefs[key]) continue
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
    // 非表示中は通知のためだけに軽く確認する (表示中も同じ間隔)
    try {
      const before = bsky.unreadCount
      const count = await bsky.refreshUnreadCount()
      if (count > before) await notify()
    } catch {
      // ネットワークエラー等は次回再試行
    }
  }

  useIntervalFn(tick, interval, { immediateCallback: true })
  watch(visibility, (v) => v === 'visible' && tick())
  watch(() => accounts.activeDid, () => {
    notified.clear()
    tick()
  })
}
