import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { dueExpiries, muteExpiryOf, muteUntil, setMuteExpiry } from '@/lib/mutes'

const ME = 'did:plc:me'
const ALICE = { did: 'did:plc:alice', handle: 'alice.test' }

describe('期限付きミュート', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('期間から解除する日時を決める', () => {
    const now = Date.parse('2026-11-28T00:00:00.000Z')
    expect(muteUntil('forever', now)).toBe(null)
    expect(muteUntil('hour', now)).toBe('2026-11-28T01:00:00.000Z')
    expect(muteUntil('day', now)).toBe('2026-11-29T00:00:00.000Z')
    expect(muteUntil('week', now)).toBe('2026-12-05T00:00:00.000Z')
  })

  it('時刻を過ぎたもの (と日時の読めないもの) だけを解除の対象にする', () => {
    const now = Date.parse('2026-11-28T12:00:00.000Z')
    const due = dueExpiries(
      {
        a: { until: '2026-11-28T11:59:59.000Z', handle: 'a' },
        b: { until: '2026-11-28T12:00:00.000Z', handle: 'b' },
        c: { until: '2026-11-28T12:00:01.000Z', handle: 'c' },
        d: { until: 'broken', handle: 'd' },
      },
      now,
    )
    expect(due.sort()).toEqual(['a', 'b', 'd'])
    expect(dueExpiries(undefined, now)).toEqual([])
  })

  it('解除予定はアカウントごとに保存し、無期限にすると消える', () => {
    setMuteExpiry(ME, ALICE, '2026-11-29T00:00:00.000Z')
    expect(muteExpiryOf(ME, ALICE.did)?.handle).toBe('alice.test')
    expect(muteExpiryOf('did:plc:other', ALICE.did)).toBe(null)
    setMuteExpiry(ME, ALICE, null)
    expect(muteExpiryOf(ME, ALICE.did)).toBe(null)
  })

  it('解除予定は公開される同期レコードに含めない', async () => {
    const { buildSyncedSettings } = await import('@/lib/settingsSync')
    setMuteExpiry(ME, ALICE, '2026-11-29T00:00:00.000Z')
    expect(JSON.stringify(buildSyncedSettings(ME))).not.toContain(ALICE.did)
  })
})
