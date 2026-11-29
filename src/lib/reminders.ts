import { ScheduleQueue } from '@/lib/schedule'
import type { ScheduledPost } from '@/lib/schedule'
import { ANDROID_CHANNEL_ID, canNotify, ensureAndroidChannel, stableNotificationIdOf } from '@/lib/notifier'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { isSignedIn } from '@/types'

/**
 * Android アプリ版: 予約投稿の時刻の通知 (#146)。
 * 予約の一覧 (localStorage) と、Android に予約した通知を突き合わせてそろえる。
 * 予約の追加・削除・投稿のたびと、アプリの起動時に呼ぶ。強制停止で Android が通知の予約を消したとき、
 * 予約の直後に削除したとき、予約投稿の機能をオフにしたとき、ログアウトしたときも、ここで正しい状態に戻る。
 */

export interface ReminderTexts {
  title: string
  body: string
}

export interface ReminderPlan {
  /** 取り消す予約済みの通知の ID */
  cancel: number[]
  /** 通知欄から消す、表示済みの通知の ID (投稿・削除済みの予約のもの) */
  removeDelivered: number[]
  /** 通知を予約する予約投稿 */
  schedule: ScheduledPost[]
}

/** 予約の一覧と、Android の通知の状態から、やることを決める (純粋関数) */
export function planReminderSync(input: {
  posts: ScheduledPost[]
  enabled: boolean
  signedIn: ReadonlySet<string>
  pendingIds: number[]
  deliveredIds: number[]
  now?: Date
}): ReminderPlan {
  const now = (input.now ?? new Date()).getTime()
  // 通知の対象: 機能がオンで、失敗していない、ログイン中のアカウントの予約
  const active = input.enabled ? input.posts.filter((p) => !p.error && input.signedIn.has(p.did)) : []
  const activeIds = new Set(active.map((p) => stableNotificationIdOf(p.id)))
  const future = active.filter((p) => Date.parse(p.scheduledAt) > now)
  const futureIds = new Set(future.map((p) => stableNotificationIdOf(p.id)))
  const pending = new Set(input.pendingIds)
  return {
    cancel: input.pendingIds.filter((id) => !futureIds.has(id)),
    // 予約投稿の通知は負の ID。一覧に残っている (まだ投稿していない) 予約の通知は消さない
    removeDelivered: input.deliveredIds.filter((id) => id < 0 && !activeIds.has(id)),
    schedule: future.filter((p) => !pending.has(stableNotificationIdOf(p.id))),
  }
}

let chain: Promise<void> = Promise.resolve()

/** そろえる処理を 1 つずつ順に行う (予約の直後に削除しても、順番が入れ替わらないように) */
export function syncReminders(texts: ReminderTexts): Promise<void> {
  if (!__ANDROID_APP__) return Promise.resolve()
  chain = chain.then(() => doSync(texts)).catch((e) => console.warn('Failed to sync reminders', e))
  return chain
}

async function doSync(texts: ReminderTexts) {
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  let posts: ScheduledPost[] = []
  try {
    posts = new ScheduleQueue(window.localStorage).list()
  } catch {
    // localStorage が使えないときは、通知をすべて取り消す
  }
  const accounts = useAccountsStore()
  const [pending, delivered] = await Promise.all([LocalNotifications.getPending(), LocalNotifications.getDeliveredNotifications()])
  const plan = planReminderSync({
    posts,
    enabled: useSettingsStore().features.scheduledPosts,
    signedIn: new Set(accounts.accounts.filter(isSignedIn).map((a) => a.did)),
    pendingIds: pending.notifications.filter((n) => n.extra?.kind === 'scheduled').map((n) => n.id),
    deliveredIds: delivered.notifications.map((n) => n.id),
  })
  if (plan.cancel.length) await LocalNotifications.cancel({ notifications: plan.cancel.map((id) => ({ id })) })
  if (plan.removeDelivered.length) await LocalNotifications.removeDeliveredNotificationsById({ ids: plan.removeDelivered })
  // 通知の許可がないときは尋ねずに、予約だけにする (許可は予約したときに一度だけ尋ねる)
  if (!plan.schedule.length || !(await canNotify())) return
  await ensureAndroidChannel()
  await LocalNotifications.schedule({
    notifications: plan.schedule.map((p) => ({
      id: stableNotificationIdOf(p.id),
      // 投稿の内容やアカウント名は入れない
      title: texts.title,
      body: texts.body,
      channelId: ANDROID_CHANNEL_ID,
      // 正確なアラームの権限は使わない (省電力の状態によっては遅れる)
      schedule: { at: new Date(p.scheduledAt), allowWhileIdle: true },
      isExactNotification: false,
      extra: { kind: 'scheduled' },
    })),
  })
}
