import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Agent } from '@atproto/api'

// 自分だけのスペースのデータを消す (#232): 偽の Agent。コレクション → rkey → レコード を持ち、呼び出しを記録する
const A = 'did:plc:alice'
const NS = 'org.forza7.redocean'

type Call = { api: string; params: Record<string, unknown> }
let calls: Call[] = []
let server: Record<string, Record<string, unknown>> = {}
let listError: { status: number; error: string } | null = null
let failRkeys = new Set<string>()
let deleteDelay = 0
let currentAgent: Agent | null = null
const xrpcError = (status: number, error: string) => Object.assign(new Error(error), { status, error })

function fakeAgent(did: string): Agent {
  const space = {
    getSpace: async (params: Record<string, unknown>) => ({ data: { space: params.space } }),
    createSpace: async () => ({ data: {} }),
    listRecords: async (params: Record<string, unknown>) => {
      calls.push({ api: 'listRecords', params })
      if (listError) throw xrpcError(listError.status, listError.error)
      const col = server[String(params.collection)] ?? {}
      return { data: { records: Object.entries(col).map(([rkey, value]) => ({ rkey, value })) } }
    },
    deleteRecord: async (params: Record<string, unknown>) => {
      calls.push({ api: 'deleteRecord', params })
      if (deleteDelay) await new Promise((r) => setTimeout(r, deleteDelay))
      if (failRkeys.has(String(params.rkey))) throw xrpcError(500, 'InternalServerError')
      delete server[String(params.collection)]?.[String(params.rkey)]
      return { data: {} }
    },
    putRecord: async (params: Record<string, unknown>) => {
      calls.push({ api: 'putRecord', params })
      ;(server[String(params.collection)] ??= {})[String(params.rkey)] = params.record
      return { data: {} }
    },
  }
  return { did, com: { atproto: { space } } } as unknown as Agent
}

vi.mock('@/lib/agent', () => ({
  hasAgent: () => currentAgent !== null,
  useAgent: () => {
    if (!currentAgent) throw new Error('no agent')
    return currentAgent
  },
}))

const lib = await import('@/lib/spaceCleanup')
const { useSettingsStore } = await import('@/stores/settings')
const { useBskyStore } = await import('@/stores/bsky')
const { useDeviceSyncStore } = await import('@/stores/deviceSync')
const { useAccountsStore } = await import('@/stores/accounts')
const deviceSync = await import('@/lib/deviceSync')
const { SpaceUnavailableError } = await import('@/lib/space')

const deletes = () => calls.filter((c) => c.api === 'deleteRecord')

function seed() {
  server = {
    [`${NS}.settings`]: { self: { a: 1 } },
    [`${NS}.deviceData`]: { mutedDomains: { data: [] }, deck: { data: [] } },
    [`${NS}.bookmark`]: { b1: {}, b2: {} },
    [`${NS}.bookmarkFolder`]: { f1: {} },
    [`${NS}.joinedSpace`]: { j1: {} },
    // 消す範囲に入らないもの (グループ・親しい友だち)
    [`${NS}.groupNote`]: { g1: {} },
    [`${NS}.circlePost`]: { c1: {} },
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  calls = []
  seed()
  listError = null
  failRkeys = new Set()
  deleteDelay = 0
  currentAgent = fakeAgent(A)
  localStorage.clear()
  useBskyStore().userDid = A
})

describe('消す範囲', () => {
  it('端末のデータだけ: deviceData のレコードだけを消す', async () => {
    const result = await lib.deletePersonalSpaceData(A, 'deviceData')
    expect(result).toEqual({ deleted: 2, failed: 0, aborted: false })
    expect(server[`${NS}.deviceData`]).toEqual({})
    expect(Object.keys(server[`${NS}.settings`]!)).toEqual(['self'])
    expect(Object.keys(server[`${NS}.bookmark`]!)).toHaveLength(2)
    expect(Object.keys(server[`${NS}.joinedSpace`]!)).toHaveLength(1)
  })

  it('すべて: 設定・端末のデータ・ブックマーク・フォルダ・参加の記録を消し、グループ・親しい友だちは残す', async () => {
    const result = await lib.deletePersonalSpaceData(A, 'all')
    expect(result.deleted).toBe(7)
    for (const c of ['settings', 'deviceData', 'bookmark', 'bookmarkFolder', 'joinedSpace']) expect(server[`${NS}.${c}`]).toEqual({})
    expect(server[`${NS}.groupNote`]).toEqual({ g1: {} })
    expect(server[`${NS}.circlePost`]).toEqual({ c1: {} })
    // 自分のスペース (自分の DID) のレコードだけを消す
    for (const c of deletes()) {
      expect(c.params.repo).toBe(A)
      expect(c.params.space).toBe(`at:space/${A}/${NS}.personal/self`)
    }
  })

  it('スペースがなければ 0 件で終わる', async () => {
    listError = { status: 400, error: 'SpaceNotFound' }
    expect(await lib.deletePersonalSpaceData(A, 'all')).toEqual({ deleted: 0, failed: 0, aborted: false })
  })
})

describe('端末のデータ・同期', () => {
  it('端末のデータは消さず、同期をオフにし、同期の状態だけを消す', async () => {
    const settings = useSettingsStore()
    settings.features.spaceDeviceSync = true
    settings.features.spaceSync = true
    settings.mutedDomains = { [A]: ['example.com'] }
    const store = useDeviceSyncStore()
    store.meta = { [A]: { mutedDomains: { hash: 'x', remoteAt: null, changedAt: null } }, 'did:plc:bob': {} }
    store.syncedAt = { [A]: '2026-01-01T00:00:00.000Z', 'did:plc:bob': '2026-01-01T00:00:00.000Z' }

    await lib.deletePersonalSpaceData(A, 'deviceData')
    expect(settings.features.spaceDeviceSync).toBe(false)
    // 端末のデータだけを消すときは、設定のスペースへの保存はそのまま
    expect(settings.features.spaceSync).toBe(true)
    expect(settings.mutedDomains[A]).toEqual(['example.com'])
    expect(store.meta[A]).toBeUndefined()
    expect(store.syncedAt[A]).toBeUndefined()
    // ほかのアカウントの状態は残す
    expect(store.meta['did:plc:bob']).toEqual({})
  })

  it('すべて消すときは、設定のスペースへの保存もオフにする', async () => {
    const settings = useSettingsStore()
    settings.features.spaceDeviceSync = true
    settings.features.spaceSync = true
    settings.features.privateBookmarks = true
    await lib.deletePersonalSpaceData(A, 'all')
    expect(settings.features.spaceDeviceSync).toBe(false)
    expect(settings.features.spaceSync).toBe(false)
    // 自動で保存しない機能はそのまま
    expect(settings.features.privateBookmarks).toBe(true)
  })

  it('同期の途中なら終わるのを待ってから消し、消したあとに保存し直さない', async () => {
    const settings = useSettingsStore()
    settings.features.spaceDeviceSync = true
    settings.mutedDomains = { [A]: ['example.com'] }
    useAccountsStore().activeDid = A
    deleteDelay = 1
    // 同期を始めてすぐ消す
    const sync = deviceSync.syncActiveAccount()
    await lib.deletePersonalSpaceData(A, 'deviceData')
    await sync
    const firstDelete = calls.findIndex((c) => c.api === 'deleteRecord')
    const lastPut = calls.map((c) => c.api).lastIndexOf('putRecord')
    expect(firstDelete).toBeGreaterThanOrEqual(0)
    expect(lastPut).toBeLessThan(firstDelete)
    expect(server[`${NS}.deviceData`]).toEqual({})
    // 端末のデータは残る
    expect(settings.mutedDomains[A]).toEqual(['example.com'])
  })
})

describe('二重押し・失敗', () => {
  it('二重に押しても 1 回だけ走る', async () => {
    deleteDelay = 5
    const p1 = lib.deletePersonalSpaceData(A, 'deviceData')
    const p2 = lib.deletePersonalSpaceData(A, 'deviceData')
    expect(p2).toBe(p1)
    expect(lib.spaceCleanupBusy.value).toBe(true)
    await Promise.all([p1, p2])
    expect(deletes()).toHaveLength(2)
    expect(lib.spaceCleanupBusy.value).toBe(false)
  })

  it('スペースが使えない (権限がない) ときは SpaceUnavailableError を投げ、終わったら押せるようになる', async () => {
    listError = { status: 403, error: 'ScopeMissingError' }
    const err = await lib.deletePersonalSpaceData(A, 'all').catch((e) => e)
    expect(err).toBeInstanceOf(SpaceUnavailableError)
    expect((err as InstanceType<typeof SpaceUnavailableError>).reason).toBe('scope')
    expect(lib.spaceCleanupBusy.value).toBe(false)
  })

  it('サーバーが対応していないときは理由が unsupported', async () => {
    listError = { status: 501, error: 'MethodNotImplemented' }
    const err = await lib.deletePersonalSpaceData(A, 'deviceData').catch((e) => e)
    expect((err as InstanceType<typeof SpaceUnavailableError>).reason).toBe('unsupported')
  })

  it('1 件ずつの失敗は数えて、残りは消す', async () => {
    failRkeys = new Set(['b1'])
    const result = await lib.deletePersonalSpaceData(A, 'all')
    expect(result.failed).toBe(1)
    expect(result.deleted).toBe(6)
    expect(Object.keys(server[`${NS}.bookmark`]!)).toEqual(['b1'])
  })

  it('いま表示中のアカウントでなければ消さない', async () => {
    useBskyStore().userDid = 'did:plc:bob'
    await expect(lib.deletePersonalSpaceData(A, 'all')).rejects.toBeInstanceOf(lib.SpaceCleanupAccountError)
    expect(deletes()).toHaveLength(0)
  })

  it('途中でアカウントが切り替わったら止める', async () => {
    let n = 0
    const result = await lib.deletePersonalCollections(currentAgent!, A, lib.CLEANUP_COLLECTIONS.all, () => n++ < 3)
    expect(result.aborted).toBe(true)
    expect(deletes().length).toBeLessThan(7)
  })
})
