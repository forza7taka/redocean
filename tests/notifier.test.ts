import { describe, expect, it } from 'vitest'
import { notificationIdOf } from '@/lib/notifier'

describe('notificationIdOf (#138)', () => {
  it('同じ通知には同じ ID、違う通知には違う ID を付ける (Android の通知の ID は 32 ビットの整数)', () => {
    const a = notificationIdOf('at://did:plc:a/app.bsky.feed.like/1')
    expect(notificationIdOf('at://did:plc:a/app.bsky.feed.like/1')).toBe(a)
    expect(notificationIdOf('at://did:plc:a/app.bsky.feed.like/2')).not.toBe(a)
    expect(Number.isInteger(a)).toBe(true)
    expect(a).toBeGreaterThanOrEqual(-(2 ** 31))
    expect(a).toBeLessThan(2 ** 31)
  })
})
