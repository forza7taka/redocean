import { describe, expect, it } from 'vitest'
import { lastPosted, notifyPosted, RESUME_REFRESH_AFTER, shouldRefreshOnResume } from '@/lib/feedSignals'

describe('戻ったときに新着を読み直すか (#212)', () => {
  it('前の更新から一定時間たっていれば読み直す', () => {
    expect(shouldRefreshOnResume(0, RESUME_REFRESH_AFTER, 0)).toBe(true)
    expect(shouldRefreshOnResume(0, RESUME_REFRESH_AFTER - 1, 0)).toBe(false)
  })

  it('前の更新のあとに自分が投稿していれば、すぐ読み直す', () => {
    expect(shouldRefreshOnResume(1000, 2000, 1500)).toBe(true)
    expect(shouldRefreshOnResume(1000, 2000, 500)).toBe(false)
  })

  it('投稿の合図を覚える', () => {
    notifyPosted(12345)
    expect(lastPosted()).toBe(12345)
  })
})
