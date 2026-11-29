import { describe, expect, it } from 'vitest'
import { planReminderSync, syncReminders } from '@/lib/reminders'
import { stableNotificationIdOf } from '@/lib/notifier'
import type { ScheduledPost } from '@/lib/schedule'

const now = new Date('2026-11-29T00:00:00Z')
const post = (id: string, at: string, extra: Partial<ScheduledPost> = {}): ScheduledPost => ({
  id,
  did: 'did:plc:a',
  text: 'x',
  langs: [],
  interaction: { allowQuote: true, rules: [] } as unknown as ScheduledPost['interaction'],
  scheduledAt: at,
  createdAt: '2026-11-28T00:00:00Z',
  ...extra,
})
const signedIn = new Set(['did:plc:a'])
const idOf = stableNotificationIdOf

describe('planReminderSync (#146)', () => {
  it('通知のない、先の予約には通知を予約する', () => {
    const p = post('p1', '2026-11-30T00:00:00Z')
    const plan = planReminderSync({ posts: [p], enabled: true, signedIn, pendingIds: [], deliveredIds: [], now })
    expect(plan.schedule).toEqual([p])
    expect(plan.cancel).toEqual([])
  })

  it('予約済みの通知は、もう一度予約しない', () => {
    const p = post('p1', '2026-11-30T00:00:00Z')
    const plan = planReminderSync({ posts: [p], enabled: true, signedIn, pendingIds: [idOf('p1')], deliveredIds: [], now })
    expect(plan.schedule).toEqual([])
    expect(plan.cancel).toEqual([])
  })

  it('強制停止で Android が消した通知の予約を、起動時に戻す', () => {
    const posts = [post('p1', '2026-11-30T00:00:00Z'), post('p2', '2026-12-01T00:00:00Z')]
    const plan = planReminderSync({ posts, enabled: true, signedIn, pendingIds: [], deliveredIds: [], now })
    expect(plan.schedule.map((p) => p.id)).toEqual(['p1', 'p2'])
  })

  it('一覧にない予約 (削除・投稿済み・壊れた一覧) の通知は取り消し、表示済みの通知も消す', () => {
    const plan = planReminderSync({ posts: [], enabled: true, signedIn, pendingIds: [idOf('gone')], deliveredIds: [idOf('posted')], now })
    expect(plan.cancel).toEqual([idOf('gone')])
    expect(plan.removeDelivered).toEqual([idOf('posted')])
  })

  it('まだ投稿していない予約の、表示済みの通知は残す', () => {
    const p = post('p1', '2026-11-28T23:00:00Z')
    const plan = planReminderSync({ posts: [p], enabled: true, signedIn, pendingIds: [], deliveredIds: [idOf('p1')], now })
    expect(plan.removeDelivered).toEqual([])
    expect(plan.schedule).toEqual([])
  })

  it('予約投稿の機能がオフのときは、すべての通知を取り消す', () => {
    const p = post('p1', '2026-11-30T00:00:00Z')
    const plan = planReminderSync({ posts: [p], enabled: false, signedIn, pendingIds: [idOf('p1')], deliveredIds: [idOf('p1')], now })
    expect(plan.cancel).toEqual([idOf('p1')])
    expect(plan.removeDelivered).toEqual([idOf('p1')])
    expect(plan.schedule).toEqual([])
  })

  it('ログアウトしたアカウントの予約・失敗した予約には通知を出さない', () => {
    const posts = [post('p1', '2026-11-30T00:00:00Z', { did: 'did:plc:other' }), post('p2', '2026-11-30T00:00:00Z', { error: 'x' })]
    const plan = planReminderSync({ posts, enabled: true, signedIn, pendingIds: [idOf('p1'), idOf('p2')], deliveredIds: [], now })
    expect(plan.schedule).toEqual([])
    expect(plan.cancel.sort()).toEqual([idOf('p1'), idOf('p2')].sort())
  })

  it('Bluesky の通知 (0 以上の ID) は消さない', () => {
    const plan = planReminderSync({ posts: [], enabled: true, signedIn, pendingIds: [], deliveredIds: [5, 123], now })
    expect(plan.removeDelivered).toEqual([])
  })

  it('ブラウザ版では何もしない', async () => {
    await expect(syncReminders({ title: 't', body: 'b' })).resolves.toBeUndefined()
  })
})
