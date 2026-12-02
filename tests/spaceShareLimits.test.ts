import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Agent } from '@atproto/api'

// 共有するスペースの全員分の読み込み (#226): 書いた人の上限を知らせる・全体の期限・打ち切り・ログアウトで消す

vi.mock('@/lib/agent', () => ({ resolvePds: vi.fn(async () => 'https://pds.example') }))
vi.mock('@atproto/crypto', () => ({
  P256Keypair: { create: vi.fn(async () => ({ did: () => 'did:key:test' })) },
}))
vi.mock('@atproto/space', () => ({
  createSpaceSigHeaders: vi.fn(async ({ authorization }: { authorization: string }) => ({ headers: { authorization } })),
}))

import { GROUP_COLLECTIONS, GROUP_SPACE_TYPE } from '@/lib/space'
import { MAX_WRITERS, READ_ALL_TIMEOUT_MS, abortable, listAllSharedRecords, parseSharedRef, sharedStateAccounts } from '@/lib/spaceShare'
import { loadBoard, loadList } from '@/lib/group'
import { runLogoutHooks } from '@/lib/logoutHooks'

const ME = 'did:plc:mmmmmmmmmmmmmmmmmmmmmmmm'
const OWNER = 'did:plc:oooooooooooooooooooooooo'
const NOW = '2026-12-02T00:00:00.000Z'
const did = (i: number) => `did:plc:w${String(i).padStart(23, '0')}`

function fakeAgent(): Agent {
  return {
    com: {
      atproto: {
        space: {
          getDelegationToken: vi.fn(async () => ({ data: { token: 'deleg' } })),
          listRecords: vi.fn(async () => ({ data: { records: [] } })),
        },
      },
    },
  } as unknown as Agent
}

/** listWriters が返す人 */
let writers: string[] = []
let writersCursor: string | undefined
/** 応答を返さない (打ち切られるまで待つ) 書いた人 */
const hanging = new Set<string>()
const signals: AbortSignal[] = []

beforeEach(() => {
  writers = []
  writersCursor = undefined
  hanging.clear()
  signals.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: URL | string, init?: RequestInit) => {
      const url = new URL(String(input))
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
      if (url.pathname.endsWith('authorizeSpaceSync')) return json({ credential: 'cred' })
      if (url.pathname.endsWith('listWriters')) {
        return json({ repos: writers.map((repo) => ({ repo })), ...(writersCursor ? { cursor: writersCursor } : {}) })
      }
      if (url.pathname.endsWith('listRecords')) {
        const repo = url.searchParams.get('repo') ?? ''
        if (init?.signal) signals.push(init.signal)
        if (hanging.has(repo)) {
          return new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
          })
        }
        return json({ records: [{ rkey: '3mnote', value: { text: `by ${repo}`, createdAt: NOW } }] })
      }
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  vi.useRealTimers()
})

const group = () => parseSharedRef(`at:space/${OWNER}/${GROUP_SPACE_TYPE}/3mgroup`)!

describe('書いた人の上限 (#226)', () => {
  it('上限を超えたら切ったことを返す (掲示板・リストの画面に出す)', async () => {
    writers = Array.from({ length: MAX_WRITERS + 50 }, (_, i) => did(i))
    const result = await listAllSharedRecords(fakeAgent(), ME, group(), GROUP_COLLECTIONS.note)
    expect(result.truncated).toBe(true)
    // 上限の人数 + 持ち主 (自分の分は自分の PDS から読み、0 件)
    expect(new Set(result.records.map((r) => r.repo)).size).toBe(MAX_WRITERS + 1)
    const board = await loadBoard(fakeAgent(), ME, group())
    expect(board.truncated).toBe(true)
    const list = await loadList(fakeAgent(), ME, group())
    expect(list.truncated).toBe(true)
  })

  it('上限以内なら切っていない。持ち主の PDS が続きを持っているときは切ったものとする', async () => {
    writers = [did(1), did(1), did(2)]
    expect((await listAllSharedRecords(fakeAgent(), ME, group(), GROUP_COLLECTIONS.note)).truncated).toBe(false)
    writersCursor = 'next'
    expect((await listAllSharedRecords(fakeAgent(), ME, group(), GROUP_COLLECTIONS.note)).truncated).toBe(true)
  })
})

describe('打ち切りと全体の期限 (#226)', () => {
  it('呼び出し元が打ち切ったら、問い合わせも止めて AbortError を投げる', async () => {
    writers = [did(1), did(2)]
    hanging.add(did(1))
    const controller = new AbortController()
    const pending = listAllSharedRecords(fakeAgent(), ME, group(), GROUP_COLLECTIONS.note, controller.signal)
    await vi.waitFor(() => expect(signals.length).toBeGreaterThan(0))
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    // 他の人の PDS への問い合わせにも打ち切りが伝わる
    expect(signals.every((s) => s.aborted)).toBe(true)
  })

  it('始める前に打ち切られていたら、問い合わせない', async () => {
    writers = [did(1)]
    const controller = new AbortController()
    controller.abort()
    await expect(listAllSharedRecords(fakeAgent(), ME, group(), GROUP_COLLECTIONS.note, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(signals).toEqual([])
  })

  it('全体の期限が来たら、読めた分だけ返し、残りは読めなかった人として数える', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    writers = [did(1), did(2), did(3)]
    hanging.add(did(2))
    hanging.add(did(3))
    const pending = listAllSharedRecords(fakeAgent(), ME, group(), GROUP_COLLECTIONS.note)
    await vi.advanceTimersByTimeAsync(READ_ALL_TIMEOUT_MS + 1)
    const result = await pending
    expect(result.failed).toBe(2)
    expect(result.records.map((r) => r.repo).sort()).toEqual([did(1), OWNER].sort())
  })

  it('abortable: 打ち切られたら待つのをやめる。元の処理の結果は他の待ち手に届く', async () => {
    let resolve!: (v: string) => void
    const shared = new Promise<string>((r) => (resolve = r))
    const controller = new AbortController()
    const a = abortable(shared, controller.signal)
    const b = abortable(shared)
    controller.abort()
    await expect(a).rejects.toMatchObject({ name: 'AbortError' })
    resolve('ok')
    await expect(b).resolves.toBe('ok')
  })
})

describe('ログアウト (#226)', () => {
  it('ログアウトしたアカウントの credential と鍵をメモリから消す', async () => {
    writers = [did(1)]
    await listAllSharedRecords(fakeAgent(), ME, group(), GROUP_COLLECTIONS.note)
    await listAllSharedRecords(fakeAgent(), OWNER, group(), GROUP_COLLECTIONS.note)
    expect(sharedStateAccounts()).toContain(ME)
    runLogoutHooks(ME)
    expect(sharedStateAccounts()).not.toContain(ME)
    expect(sharedStateAccounts()).toContain(OWNER)
  })
})
