import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { Agent } from '@atproto/api'

// 端末だけのデータの同期 (#218): 偽の Agent。スペースのレコードを DID ごとに持ち、書き込みを記録する
const A = 'did:plc:alice'
const B = 'did:plc:bob'
const OTHER = 'did:plc:other'
const COLLECTION = 'org.forza7.redocean.deviceData'

type Call = { api: string; params: Record<string, unknown> }
let calls: Call[] = []
/** 持ち主の DID → rkey → レコード */
let server: Record<string, Record<string, unknown>> = {}
let spaceError: { status: number; error: string } | null = null
let currentAgent: Agent | null = null
const xrpcError = (status: number, error: string) => Object.assign(new Error(error), { status, error })

function fakeAgent(did: string): Agent {
  const space = {
    getSpace: async (params: Record<string, unknown>) => {
      calls.push({ api: 'getSpace', params })
      if (spaceError) throw xrpcError(spaceError.status, spaceError.error)
      return { data: { space: params.space } }
    },
    createSpace: async (params: Record<string, unknown>) => {
      calls.push({ api: 'createSpace', params })
      return { data: {} }
    },
    listRecords: async (params: Record<string, unknown>) => {
      calls.push({ api: 'listRecords', params })
      if (spaceError) throw xrpcError(spaceError.status, spaceError.error)
      const repo = server[String(params.repo)] ?? {}
      return { data: { records: Object.entries(repo).map(([rkey, value]) => ({ rkey, value })) } }
    },
    putRecord: async (params: Record<string, unknown>) => {
      calls.push({ api: 'putRecord', params })
      if (spaceError) throw xrpcError(spaceError.status, spaceError.error)
      ;(server[String(params.repo)] ??= {})[String(params.rkey)] = params.record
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

const lib = await import('@/lib/deviceSync')
const { useSettingsStore } = await import('@/stores/settings')
const { useHiddenRepostersStore } = await import('@/stores/hiddenReposters')
const { useReadMarkersStore } = await import('@/stores/readMarkers')
const { useAccountsStore } = await import('@/stores/accounts')
const { useBskyStore } = await import('@/stores/bsky')
const { useDeviceSyncStore } = await import('@/stores/deviceSync')
const { SpaceUnavailableError } = await import('@/lib/space')

const puts = () => calls.filter((c) => c.api === 'putRecord')
const recordOf = (did: string, rkey: string) => server[did]?.[rkey] as { updatedAt: string; data: unknown } | undefined

function remote(did: string, category: string, data: unknown, updatedAt: string) {
  ;(server[did] ??= {})[category] = { $type: COLLECTION, version: 1, category, updatedAt, data }
}

beforeEach(() => {
  setActivePinia(createPinia())
  calls = []
  server = {}
  spaceError = null
  currentAgent = null
  localStorage.clear()
})

describe('入れるもの・入れないもの', () => {
  it('対象のデータをカテゴリごとのレコードに入れ、API キー・動画の音量・通知の許可は入れない', async () => {
    const settings = useSettingsStore()
    settings.translation.apiKey = 'secret-api-key'
    settings.video = { volume: 0.123, muted: true }
    settings.updateAccountPrefs(A, { push: { ...settings.prefsFor(A).push, enable: true } })
    settings.mutedDomains = { [A]: ['example.com'] }
    settings.profileNotes = { [A]: { [OTHER]: 'メモ' } }
    settings.searchTabs = ['#bluesky']
    await lib.syncDeviceData(fakeAgent(A), A)

    const rkeys = puts().map((c) => c.params.rkey)
    expect(rkeys).toEqual(expect.arrayContaining(['mutedDomains', 'profileNotes']))
    // 検索のタブはアプリ全体の設定なので入れない (別のアカウントとのつながりが分からないように)
    expect(rkeys).not.toContain('searchTabs')
    expect(JSON.stringify(puts())).not.toContain('#bluesky')
    for (const c of puts()) {
      expect(c.params.collection).toBe(COLLECTION)
      expect(c.params.repo).toBe(A)
      expect(String(c.params.space)).toBe(`at:space/${A}/org.forza7.redocean.personal/self`)
    }
    const all = JSON.stringify(server)
    expect(all).not.toContain('secret-api-key')
    expect(all).not.toContain('0.123')
    expect(all).not.toContain('"enable"')
    expect(recordOf(A, 'mutedDomains')?.data).toEqual(['example.com'])
  })

  it('アカウントごとのデータは、そのアカウントの分だけをそのアカウントのスペースに入れる', async () => {
    const settings = useSettingsStore()
    settings.mutedDomains = { [A]: ['alice.example'], [B]: ['bob.example'] }
    settings.profileNotes = { [A]: { [OTHER]: 'alice note' }, [B]: { [OTHER]: 'bob note' } }
    useReadMarkersStore().markers = {
      [`${A}|timeline:following`]: { key: 'a', sortAt: '2026-12-01T00:00:00.000Z', at: 1 },
      [`${B}|timeline:following`]: { key: 'b', sortAt: '2026-12-01T00:00:00.000Z', at: 1 },
    }
    useHiddenRepostersStore().byAccount = { [B]: [{ did: OTHER, handle: 'other.test' }] }
    await lib.syncDeviceData(fakeAgent(A), A)

    expect(Object.keys(server)).toEqual([A])
    const all = JSON.stringify(server[A])
    expect(all).not.toContain(B)
    expect(all).not.toContain('bob')
    expect(recordOf(A, 'readMarkers')?.data).toEqual({ 'timeline:following': { key: 'a', sortAt: '2026-12-01T00:00:00.000Z', at: 1 } })
    expect(recordOf(A, 'hiddenReposters')).toBeUndefined()
  })
})

describe('取り込み', () => {
  it('他の端末のデータを取り込む (別アカウントのデータは変えない)', async () => {
    const settings = useSettingsStore()
    settings.mutedDomains = { [B]: ['bob.example'] }
    remote(A, 'mutedDomains', ['spam.example'], '2026-12-01T00:00:00.000Z')
    remote(A, 'deck', [{ id: 'c1', type: 'timeline', width: 'wide' }], '2026-12-01T00:00:00.000Z')
    const result = await lib.syncDeviceData(fakeAgent(A), A)
    expect(result.pulled).toEqual(expect.arrayContaining(['mutedDomains', 'deck']))
    expect(settings.mutedDomains[A]).toEqual(['spam.example'])
    expect(settings.mutedDomains[B]).toEqual(['bob.example'])
    expect(settings.deck[A]).toEqual([{ id: 'c1', type: 'timeline', width: 'wide' }])
    // 取り込んだだけなら書き戻さない
    expect(puts()).toEqual([])
  })

  it('不正な値・知らない項目は無視する', () => {
    expect(lib.sanitizeCategory('mutedDomains', ['ok.example', 'javascript:alert(1)', 3, 'co.jp', 'OK.example'], A)).toEqual(['ok.example'])
    expect(
      lib.sanitizeCategory(
        'softMutes',
        [
          { did: OTHER, handle: 'other.test', avatar: 'javascript:alert(1)', displayName: 'a\u0000b', extra: 'x' },
          { did: 'not-a-did', handle: 'x.test' },
          { did: OTHER, handle: 'dup.test' },
          { did: 'did:plc:h', handle: '<img src=x>' },
        ],
        A,
      ),
    ).toEqual([{ did: OTHER, handle: 'other.test', displayName: 'ab' }])
    // リポストを隠す人に自分は入れない
    expect(lib.sanitizeCategory('hiddenReposters', [{ did: A, handle: 'me.test' }], A)).toEqual([])
    // 他人のレコードや別の種類のレコードを、期限付きブロックの解除の対象にしない
    expect(
      lib.sanitizeCategory(
        'blockExpiry',
        {
          [OTHER]: { until: '2026-12-31T00:00:00.000Z', handle: 'other.test', uri: `at://${A}/app.bsky.graph.block/3abc` },
          'did:plc:x': { until: '2026-12-31T00:00:00.000Z', handle: 'x.test', uri: `at://${OTHER}/app.bsky.graph.block/3abc` },
          'did:plc:y': { until: '2026-12-31T00:00:00.000Z', handle: 'y.test', uri: `at://${A}/app.bsky.feed.post/3abc` },
          'did:plc:z': { until: 'tomorrow', handle: 'z.test', uri: `at://${A}/app.bsky.graph.block/3abd` },
        },
        A,
      ),
    ).toEqual({ [OTHER]: { until: '2026-12-31T00:00:00.000Z', handle: 'other.test', uri: `at://${A}/app.bsky.graph.block/3abc` } })
    expect(lib.sanitizeCategory('profileNotes', { [OTHER]: '  memo  ', bad: 'x', [B]: 42 }, A)).toEqual({ [OTHER]: 'memo' })
    expect(
      lib.sanitizeCategory(
        'readMarkers',
        { 'timeline:x': { key: 'k', sortAt: 'yesterday' }, 'a|b:c': { key: 'k', sortAt: '2026-12-01T00:00:00Z' } },
        A,
      ),
    ).toEqual({})
    expect(lib.sanitizeCategory('deck', [{ type: 'evil' }, { type: 'search', query: 'q', id: 'x' }], A)).toEqual([
      { id: 'x', type: 'search', width: 'medium', query: 'q', sort: 'latest' },
    ])
  })

  it('形の違うレコード (カテゴリ・日時が不正) は取り込まない', async () => {
    const settings = useSettingsStore()
    settings.mutedDomains = { [A]: ['mine.example'] }
    ;(server[A] ??= {}).mutedDomains = { category: 'deck', updatedAt: '2026-12-01T00:00:00.000Z', data: ['evil.example'] }
    await lib.syncDeviceData(fakeAgent(A), A)
    expect(settings.mutedDomains[A]).toEqual(['mine.example'])
  })
})

describe('まとめ方', () => {
  it('初めて同期するときは、この端末とサーバーの一覧を合わせる', async () => {
    const settings = useSettingsStore()
    settings.mutedDomains = { [A]: ['local.example'] }
    remote(A, 'mutedDomains', ['remote.example'], '2026-12-01T00:00:00.000Z')
    await lib.syncDeviceData(fakeAgent(A), A)
    expect(settings.mutedDomains[A]).toEqual(['local.example', 'remote.example'])
    expect(recordOf(A, 'mutedDomains')?.data).toEqual(['local.example', 'remote.example'])
  })

  it('両方で変えたときは、新しく変えたほう (後勝ち)', async () => {
    const settings = useSettingsStore()
    const sync = useDeviceSyncStore()
    const agent = fakeAgent(A)
    settings.mutedDomains = { [A]: ['one.example'] }
    await lib.syncDeviceData(
      agent,
      A,
      () => true,
      () => '2026-12-01T00:00:00.000Z',
    )

    // この端末で 12:00 に変え、別の端末が 13:00 に保存した → サーバーを使う
    settings.mutedDomains = { [A]: ['local.example'] }
    lib.markLocalChanges(A, '2026-12-01T12:00:00.000Z')
    remote(A, 'mutedDomains', ['remote.example'], '2026-12-01T13:00:00.000Z')
    await lib.syncDeviceData(agent, A)
    expect(settings.mutedDomains[A]).toEqual(['remote.example'])

    // この端末で 15:00 に変え、別の端末が 14:00 に保存した → この端末を使って保存する
    settings.mutedDomains = { [A]: ['newer.example'] }
    lib.markLocalChanges(A, '2026-12-01T15:00:00.000Z')
    remote(A, 'mutedDomains', ['older.example'], '2026-12-01T14:00:00.000Z')
    await lib.syncDeviceData(agent, A)
    expect(settings.mutedDomains[A]).toEqual(['newer.example'])
    expect(recordOf(A, 'mutedDomains')?.data).toEqual(['newer.example'])
    expect(sync.meta[A]?.mutedDomains?.changedAt).toBeNull()
  })

  it('この端末だけで変えたら保存し、サーバーだけが変わったら取り込む', () => {
    const m = { hash: 'h1', remoteAt: '2026-12-01T00:00:00.000Z', changedAt: null }
    expect(lib.decide('deck', m, 'h2', false, { updatedAt: '2026-12-01T00:00:00.000Z' })).toBe('push')
    expect(lib.decide('deck', m, 'h1', false, { updatedAt: '2026-12-02T00:00:00.000Z' })).toBe('pull')
    expect(lib.decide('deck', m, 'h1', false, { updatedAt: '2026-12-01T00:00:00.000Z' })).toBe('none')
    expect(lib.decide('deck', undefined, 'h1', true, { updatedAt: '2026-12-01T00:00:00.000Z' })).toBe('pull')
    expect(lib.decide('deck', undefined, 'h1', true, null)).toBe('none')
    // 既読位置は、サーバーが変わっていれば必ず合わせる
    expect(lib.decide('readMarkers', m, 'h1', false, { updatedAt: '2026-12-02T00:00:00.000Z' })).toBe('merge')
  })

  it('既読位置は、フィードごとに進んだほうを使う', async () => {
    const markers = useReadMarkersStore()
    const agent = fakeAgent(A)
    markers.markers = {
      [`${A}|timeline:following`]: { key: 'new', sortAt: '2026-12-01T10:00:00.000Z', at: 5 },
      [`${A}|list:at://x/app.bsky.graph.list/1`]: { key: 'old', sortAt: '2026-12-01T01:00:00.000Z', at: 5 },
    }
    await lib.syncDeviceData(agent, A)
    // 別の端末が、Following は古い位置、リストは進んだ位置を保存した (後から保存しても戻さない)
    remote(
      A,
      'readMarkers',
      {
        'timeline:following': { key: 'older', sortAt: '2026-12-01T09:00:00.000Z', at: 9 },
        'list:at://x/app.bsky.graph.list/1': { key: 'ahead', sortAt: '2026-12-01T02:00:00.000Z', at: 9 },
        'feed:at://x/app.bsky.feed.generator/f': { key: 'f', sortAt: '2026-12-01T03:00:00.000Z', at: 9 },
      },
      '2026-12-02T00:00:00.000Z',
    )
    await lib.syncDeviceData(agent, A)
    expect(markers.get(`${A}|timeline:following`)?.key).toBe('new')
    expect(markers.get(`${A}|list:at://x/app.bsky.graph.list/1`)?.key).toBe('ahead')
    expect(markers.get(`${A}|feed:at://x/app.bsky.feed.generator/f`)?.key).toBe('f')
    // まとめた結果を保存する
    expect((recordOf(A, 'readMarkers')?.data as Record<string, { key: string }>)['timeline:following']?.key).toBe('new')
  })

  it('同じ位置なら、読んだ日時をそろえる (書き合いにならない)', () => {
    const l = { f: { key: 'k', sortAt: '2026-12-01T00:00:00.000Z', at: 1 } }
    const r = { f: { key: 'k', sortAt: '2026-12-01T00:00:00.000Z', at: 3 } }
    expect(lib.mergeReadMarkers(l, r)).toEqual(lib.mergeReadMarkers(r, l))
  })
})

describe('アカウントの切り替え・使えないとき', () => {
  it('途中でアカウントが切り替わったら、端末にもサーバーにも書かない', async () => {
    const settings = useSettingsStore()
    settings.mutedDomains = { [A]: ['local.example'] }
    remote(A, 'deck', [{ id: 'c1', type: 'timeline', width: 'wide' }], '2026-12-01T00:00:00.000Z')
    let current = true
    const agent = fakeAgent(A)
    const list = (agent.com.atproto.space as unknown as { listRecords: (p: Record<string, unknown>) => Promise<unknown> }).listRecords
    ;(agent.com.atproto.space as unknown as { listRecords: unknown }).listRecords = async (p: Record<string, unknown>) => {
      const r = await list(p)
      current = false
      return r
    }
    const result = await lib.syncDeviceData(agent, A, () => current)
    expect(result.aborted).toBe(true)
    expect(puts()).toEqual([])
    expect(settings.deck[A]).toBeUndefined()
  })

  it('アカウントを切り替えた直後は、自動の保存をしない', async () => {
    vi.useFakeTimers()
    try {
      const accounts = useAccountsStore()
      const bsky = useBskyStore()
      const settings = useSettingsStore()
      settings.features.spaceDeviceSync = true
      settings.mutedDomains = { [A]: ['a.example'], [B]: ['b.example'] }
      const scope = effectScope()
      scope.run(() => lib.useDeviceDataSync(2000))
      // A でログインして同期しておく
      currentAgent = fakeAgent(A)
      accounts.activeDid = A
      bsky.userDid = A
      await nextTick()
      await vi.runAllTimersAsync()
      await lib.syncActiveAccount()
      calls = []

      // B に切り替えた (preferences の読み込みがまだで userDid は A のまま)
      accounts.activeDid = B
      currentAgent = fakeAgent(B)
      await nextTick()
      await vi.advanceTimersByTimeAsync(2500)
      expect(puts()).toEqual([])

      // A に戻ってデータを変えたら、少し待って A のスペースに保存する
      accounts.activeDid = A
      currentAgent = fakeAgent(A)
      await nextTick()
      await vi.advanceTimersByTimeAsync(2500)
      settings.mutedDomains = { ...settings.mutedDomains, [A]: ['a.example', 'c.example'] }
      await nextTick()
      await vi.advanceTimersByTimeAsync(1000)
      expect(puts()).toEqual([])
      await vi.advanceTimersByTimeAsync(1500)
      await lib.syncActiveAccount()
      expect(puts().map((c) => [c.params.repo, c.params.rkey])).toEqual([[A, 'mutedDomains']])
      expect(JSON.stringify(server[A])).not.toContain('b.example')
      scope.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it('スペースが使えないときは理由が分かるエラーにし、端末のデータは消さない', async () => {
    const settings = useSettingsStore()
    settings.mutedDomains = { [A]: ['keep.example'] }
    spaceError = { status: 501, error: 'MethodNotImplemented' }
    await expect(lib.syncDeviceData(fakeAgent(A), A)).rejects.toBeInstanceOf(SpaceUnavailableError)
    expect(settings.mutedDomains[A]).toEqual(['keep.example'])
  })

  it('保存に失敗したカテゴリは、次の同期で保存し直す', async () => {
    const settings = useSettingsStore()
    const agent = fakeAgent(A)
    settings.mutedDomains = { [A]: ['one.example'] }
    await lib.syncDeviceData(agent, A)
    settings.mutedDomains = { [A]: ['two.example'] }
    const put = (agent.com.atproto.space as unknown as { putRecord: unknown }).putRecord
    ;(agent.com.atproto.space as unknown as { putRecord: unknown }).putRecord = async () => {
      throw xrpcError(500, 'InternalServerError')
    }
    await expect(lib.syncDeviceData(agent, A)).rejects.toThrow()
    expect(useDeviceSyncStore().meta[A]?.mutedDomains?.hash).toBe('pending')
    ;(agent.com.atproto.space as unknown as { putRecord: unknown }).putRecord = put
    await lib.syncDeviceData(agent, A)
    expect(recordOf(A, 'mutedDomains')?.data).toEqual(['two.example'])
  })

  it('大きすぎるカテゴリは保存せずに知らせる', async () => {
    const settings = useSettingsStore()
    const notes: Record<string, string> = {}
    for (let i = 0; i < 400; i++) notes[`did:plc:n${i}`] = 'あ'.repeat(1000)
    settings.profileNotes = { [A]: notes }
    const result = await lib.syncDeviceData(fakeAgent(A), A)
    expect(result.tooLarge).toEqual(['profileNotes'])
    expect(recordOf(A, 'profileNotes')).toBeUndefined()
    expect(Object.keys(settings.profileNotes[A] ?? {})).toHaveLength(400)
  })
})

afterEach(() => {
  vi.useRealTimers()
})
