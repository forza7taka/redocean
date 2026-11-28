import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// 期限付きブロック (#107): ブロックのレコードを消す呼び出しを記録する偽の Agent
const deleted: { repo: string; rkey: string }[] = []
const created: { subject: string }[] = []
let failDelete = false
vi.mock('@/lib/agent', () => ({
  hasAgent: () => true,
  useAgent: () => ({
    did: 'did:plc:me',
    app: {
      bsky: {
        graph: {
          block: {
            delete: async (p: { repo: string; rkey: string }) => {
              if (failDelete) throw new Error('network')
              deleted.push(p)
            },
            create: async (_: unknown, r: { subject: string }) => {
              created.push(r)
              return { uri: 'at://did:plc:me/app.bsky.graph.block/3newblock22', cid: 'x' }
            },
          },
        },
      },
    },
  }),
}))

import { blockExpiryOf, blockFor, blockRkeyOf, processExpiredBlocks, setBlockExpiry } from '@/lib/mutes'
import { buildSyncedSettings } from '@/lib/settingsSync'
import { useAccountsStore } from '@/stores/accounts'
import type { AnyProfileView } from '@/types'

const ME = 'did:plc:me'
const ALICE = { did: 'did:plc:alice', handle: 'alice.test' }
const BOB = { did: 'did:plc:bob', handle: 'bob.test' }
const URI = (rkey: string) => `at://${ME}/app.bsky.graph.block/${rkey}`

describe('期限付きブロック', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAccountsStore().activeDid = ME
    deleted.length = 0
    created.length = 0
    failDelete = false
  })

  it('解除できるのは自分のリポジトリのブロックのレコードだけ', () => {
    expect(blockRkeyOf(URI('3abc'), ME)).toBe('3abc')
    expect(blockRkeyOf('at://did:plc:other/app.bsky.graph.block/3abc', ME)).toBe(null)
    expect(blockRkeyOf(`at://${ME}/app.bsky.feed.post/3abc`, ME)).toBe(null)
    expect(blockRkeyOf('broken', ME)).toBe(null)
    expect(blockRkeyOf(undefined, ME)).toBe(null)
  })

  it('解除予定はアカウントごとに端末に保存し、公開される同期の設定には入れない', () => {
    setBlockExpiry(ME, ALICE, { until: '2026-11-29T00:00:00.000Z', uri: URI('3abc') })
    expect(blockExpiryOf(ME, ALICE.did)).toEqual({ until: '2026-11-29T00:00:00.000Z', uri: URI('3abc'), handle: 'alice.test' })
    expect(blockExpiryOf('did:plc:other', ALICE.did)).toBe(null)
    expect(JSON.stringify(buildSyncedSettings(ME))).not.toContain(ALICE.did)
    setBlockExpiry(ME, ALICE, null)
    expect(blockExpiryOf(ME, ALICE.did)).toBe(null)
  })

  it('期間を選んでブロックすると、作ったレコードの URI と解除予定を保存する。無期限なら保存しない', async () => {
    const profile = { ...ALICE } as AnyProfileView
    await blockFor(ME, profile, 'day')
    expect(created).toEqual([expect.objectContaining({ subject: ALICE.did })])
    expect(profile.viewer?.blocking).toBe(URI('3newblock22'))
    expect(blockExpiryOf(ME, ALICE.did)?.uri).toBe(URI('3newblock22'))

    // すでにブロック中なら作り直さず、無期限にすると解除予定を消す
    await blockFor(ME, profile, 'forever')
    expect(created).toHaveLength(1)
    expect(blockExpiryOf(ME, ALICE.did)).toBe(null)
  })

  it('使うアカウント (Agent) が指定したアカウントと違うときは、ブロックせず解除予定も保存しない', async () => {
    const profile = { ...ALICE } as AnyProfileView
    await expect(blockFor('did:plc:other', profile, 'day')).rejects.toThrow()
    expect(created).toEqual([])
    expect(blockExpiryOf('did:plc:other', ALICE.did)).toBe(null)
    expect(blockExpiryOf(ME, ALICE.did)).toBe(null)
  })

  it('期限を過ぎたブロックのレコードだけを消し、解除予定も消す', async () => {
    const now = Date.parse('2026-11-28T12:00:00.000Z')
    setBlockExpiry(ME, ALICE, { until: '2026-11-28T11:00:00.000Z', uri: URI('3alice') })
    setBlockExpiry(ME, BOB, { until: '2026-11-28T13:00:00.000Z', uri: URI('3bob') })
    expect(await processExpiredBlocks(now)).toBe(1)
    expect(deleted).toEqual([{ repo: ME, rkey: '3alice' }])
    expect(blockExpiryOf(ME, ALICE.did)).toBe(null)
    expect(blockExpiryOf(ME, BOB.did)).not.toBe(null)
  })

  it('消せなかったときは解除予定を残して次回に再試行する', async () => {
    failDelete = true
    setBlockExpiry(ME, ALICE, { until: '2026-11-28T11:00:00.000Z', uri: URI('3alice') })
    expect(await processExpiredBlocks(Date.parse('2026-11-28T12:00:00.000Z'))).toBe(0)
    expect(blockExpiryOf(ME, ALICE.did)).not.toBe(null)
  })

  it('自分のブロックのレコードでないものは消さずに、解除予定だけ消す', async () => {
    setBlockExpiry(ME, ALICE, { until: '2026-11-28T11:00:00.000Z', uri: 'at://did:plc:other/app.bsky.graph.block/3x' })
    expect(await processExpiredBlocks(Date.parse('2026-11-28T12:00:00.000Z'))).toBe(0)
    expect(deleted).toEqual([])
    expect(blockExpiryOf(ME, ALICE.did)).toBe(null)
  })
})
