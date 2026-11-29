import { describe, expect, it } from 'vitest'
import { notificationIdOf } from '@/lib/notifier'

describe('notificationIdOf (#138)', () => {
  it('同じ通知には同じ ID、違う通知には違う ID を付ける (Android の通知の ID は 32 ビットの整数)', () => {
    const a = notificationIdOf('at://did:plc:a/app.bsky.feed.like/1')
    expect(notificationIdOf('at://did:plc:a/app.bsky.feed.like/1')).toBe(a)
    expect(notificationIdOf('at://did:plc:a/app.bsky.feed.like/2')).not.toBe(a)
    expect(Number.isInteger(a)).toBe(true)
    expect(a).toBeGreaterThanOrEqual(0)
    expect(a).toBeLessThan(2 ** 31)
  })

  it('別の通知どうしは重ならない (連番)', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 1000; i++) seen.add(notificationIdOf(`at://did:plc:x/app.bsky.feed.like/${i}`))
    expect(seen.size).toBe(1000)
  })
})

describe('予約投稿の通知 (#146)', () => {
  it('予約の識別子から、毎回同じ ID を作る (アプリを開き直しても取り消せるように)', async () => {
    const { stableNotificationIdOf } = await import('@/lib/notifier')
    expect(stableNotificationIdOf('abc-123')).toBe(stableNotificationIdOf('abc-123'))
    expect(stableNotificationIdOf('abc-123')).not.toBe(stableNotificationIdOf('abc-124'))
  })

  it('連番の通知の ID (0 以上) と重ならない', async () => {
    const { stableNotificationIdOf } = await import('@/lib/notifier')
    for (const key of ['a', 'b', 'mn1k2-xyz', '']) {
      const id = stableNotificationIdOf(key)
      expect(id).toBeLessThan(0)
      expect(id).toBeGreaterThanOrEqual(-(2 ** 31))
    }
  })
})
