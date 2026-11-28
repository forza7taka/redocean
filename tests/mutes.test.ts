import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { dueExpiries, isSoftMuted, isSoftMutedItem, muteExpiryOf, muteUntil, setMuteExpiry, setSoftMute, softMutedDids } from '@/lib/mutes'
import { buildSyncedSettings } from '@/lib/settingsSync'
import type { FeedViewPost } from '@/types'

const ME = 'did:plc:me'
const ALICE = { did: 'did:plc:alice', handle: 'alice.test' }
const BOB = { did: 'did:plc:bob', handle: 'bob.test' }

function item(author: string, repostBy?: string): Pick<FeedViewPost, 'post' | 'reason'> {
  return {
    post: { author: { did: author } } as FeedViewPost['post'],
    reason: repostBy ? ({ $type: 'app.bsky.feed.defs#reasonRepost', by: { did: repostBy } } as FeedViewPost['reason']) : undefined,
  }
}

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
})

describe('弱いミュート', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('投稿者かリポストした人が対象ならフィードで隠す', () => {
    const dids = new Set([ALICE.did])
    expect(isSoftMutedItem(item(ALICE.did), dids)).toBe(true)
    expect(isSoftMutedItem(item(BOB.did, ALICE.did), dids)).toBe(true)
    expect(isSoftMutedItem(item(BOB.did), dids)).toBe(false)
    expect(isSoftMutedItem(item(ALICE.did), new Set())).toBe(false)
  })

  it('アカウントごとに追加・解除できる', () => {
    setSoftMute(ME, ALICE, true)
    setSoftMute(ME, ALICE, true)
    expect([...softMutedDids(ME)]).toEqual([ALICE.did])
    expect(isSoftMuted(ME, ALICE.did)).toBe(true)
    expect(isSoftMuted('did:plc:other', ALICE.did)).toBe(false)
    setSoftMute(ME, ALICE, false)
    expect(isSoftMuted(ME, ALICE.did)).toBe(false)
  })

  it('弱いミュートと解除予定は公開される同期レコードに含めない', () => {
    setSoftMute(ME, ALICE, true)
    setMuteExpiry(ME, BOB, '2026-11-29T00:00:00.000Z')
    const json = JSON.stringify(buildSyncedSettings(ME))
    expect(json).not.toContain(ALICE.did)
    expect(json).not.toContain(BOB.did)
  })
})
