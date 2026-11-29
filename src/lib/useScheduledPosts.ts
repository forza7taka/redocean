import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { useDocumentVisibility, useEventListener, useIntervalFn } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { RichText } from '@atproto/api'
import { resume } from '@/lib/agent'
import { applyInteractionSettings } from '@/lib/postGates'
import { dueScheduled, SCHEDULE_STORAGE_KEY, ScheduleQueue } from '@/lib/schedule'
import type { ScheduledPost } from '@/lib/schedule'
import { useSettingsStore } from '@/stores/settings'
import { useToast } from '@/common/toast'
import { requestNotifyPermission } from '@/lib/notifier'
import { syncReminders } from '@/lib/reminders'

/** 予約の一覧が変わったことを画面に知らせる (他のタブでの変更も storage イベントで受け取る) */
const version = ref(0)

function queue(): ScheduleQueue | null {
  try {
    return new ScheduleQueue(window.localStorage)
  } catch {
    // localStorage が使えない (プライベートモードなど)
    return null
  }
}

/** 予約投稿の通知の文言 (投稿の内容は入れない) */
export const reminderTexts = (t: (key: string) => string) => ({
  title: t('composePlus.scheduledReminderTitle'),
  body: t('composePlus.scheduledReminderBody'),
})

/** 予約の一覧と操作 (投稿画面で使う) */
export function useScheduledPosts(did: Ref<string | null>) {
  const { t } = useI18n()
  const list = computed<ScheduledPost[]>(() => {
    void version.value
    try {
      return did.value ? (queue()?.list(did.value) ?? []) : []
    } catch {
      return []
    }
  })
  const change = <T>(fn: (q: ScheduleQueue) => T): T => {
    const q = queue()
    if (!q) throw new Error('localStorage is not available')
    const result = fn(q)
    version.value++
    return result
  }
  return {
    list,
    add: (post: Omit<ScheduledPost, 'id' | 'createdAt'>) => {
      const item = change((q) => q.add(post))
      // Android アプリ版: 予約した時刻に通知を出す。通知の許可は、予約したこの操作のときに尋ねる (失敗しても予約は残す)
      if (__ANDROID_APP__) void requestNotifyPermission().finally(() => syncReminders(reminderTexts(t)))
      return item
    },
    remove: (id: string) => {
      change((q) => q.remove(id))
      void syncReminders(reminderTexts(t))
    },
    retry: (id: string) => change((q) => q.retry(id)),
  }
}

/** 予約した投稿を 1 件投稿する (本文・言語・返信と引用の設定のみ) */
async function publish(item: ScheduledPost) {
  const agent = await resume(item.did)
  if (!agent) throw new Error('Not signed in')
  const rt = new RichText({ text: item.text.trim() })
  await rt.detectFacets(agent)
  const created = await agent.post({ text: rt.text, facets: rt.facets, langs: item.langs.length ? item.langs : undefined })
  // 投稿は済んでいるので、制限の設定に失敗しても投稿の失敗にはしない
  await applyInteractionSettings(agent, created.uri, item.interaction, { isRoot: true }).catch(() => undefined)
}

/**
 * 時刻になった予約投稿を投稿する (App.vue で 1 回だけ使う)。
 * タブを開いている間だけ動く。複数のタブが開いていても二重に投稿しないよう、
 * Web Locks で 1 つのタブだけが処理し、投稿する前に一覧から取り出す。
 */
export function useScheduledPoster(interval = 15_000) {
  const { t } = useI18n()
  const settings = useSettingsStore()
  const toast = useToast()
  const visibility = useDocumentVisibility()
  let running = false

  async function run() {
    const q = queue()
    if (!q) return
    for (const due of dueScheduled(q.list())) {
      const item = q.claim(due.id)
      if (!item) continue
      // 通知より先に投稿できたときは通知を取り消し、表示済みの通知も消す (投稿していないと誤解させない)
      void syncReminders(reminderTexts(t))
      version.value++
      try {
        await publish(item)
        toast.success(t('composePlus.scheduledSent'))
      } catch (e) {
        q.fail(item, e instanceof Error ? e.message : String(e))
        toast.error(t('composePlus.scheduledFailed'))
      }
      version.value++
    }
  }

  async function tick() {
    if (running || !settings.features.scheduledPosts || !navigator.onLine) return
    running = true
    try {
      if (navigator.locks)
        await navigator.locks.request('redocean-scheduled-posts', { ifAvailable: true }, (lock) => (lock ? run() : undefined))
      else await run()
    } catch {
      // 次の確認で再試行する
    } finally {
      running = false
    }
  }

  // 起動直後はログインの再開と重ならないよう、最初の確認は 1 周期あとにする
  useIntervalFn(tick, interval)
  watch(visibility, (v) => v === 'visible' && tick())
  useEventListener(window, 'storage', (e: StorageEvent) => {
    if (e.key === SCHEDULE_STORAGE_KEY) version.value++
  })
  useEventListener(window, 'online', tick)
}
