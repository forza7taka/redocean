import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Agent } from '@atproto/api'

// 共有するスペースの読み取り (#220・#221): credential をアカウントごとに分けること、
// 外された・消されたスペースと読めなかった人の見分け

vi.mock('@/lib/agent', () => ({ resolvePds: vi.fn(async () => 'https://pds.example') }))

let keySeq = 0
vi.mock('@atproto/crypto', () => ({
  P256Keypair: { create: vi.fn(async () => ({ did: () => `did:key:test${++keySeq}` })) },
}))
vi.mock('@atproto/space', () => ({
  createSpaceSigHeaders: vi.fn(async ({ authorization }: { authorization: string }) => ({
    headers: { authorization, 'atproto-space-sig': 'sig' },
  })),
}))

import { CIRCLE_COLLECTIONS, CIRCLE_SPACE_TYPE } from '@/lib/space'
import { listSharedRecords, parseSharedRef } from '@/lib/spaceShare'
import type { JoinedSpace } from '@/lib/spaceShare'
import { loadCircleFeed } from '@/lib/circle'

const A = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa'
const B = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb'
const OWNER = 'did:plc:oooooooooooooooooooooooo'
const OTHER = 'did:plc:xxxxxxxxxxxxxxxxxxxxxxxx'
const NOW = '2026-12-02T00:00:00.000Z'

const xrpcError = (status: number, error: string) => Object.assign(new Error(error), { status, error })

/** 偽の Agent (自分の PDS)。getDelegationToken はアカウントごとに違うトークンを返す */
function fakeAgent(did: string, opts: { ownCircle?: boolean } = {}) {
  const getDelegationToken = vi.fn(async () => ({ data: { token: `deleg-${did}` } }))
  const agent = {
    com: {
      atproto: {
        space: {
          getDelegationToken,
          getSpace: vi.fn(async () => {
            if (!opts.ownCircle) throw xrpcError(400, 'SpaceNotFound')
            return { data: {} }
          }),
          listRecords: vi.fn(async () => ({
            data: { records: [{ rkey: '3mown', value: { text: '自分の投稿', createdAt: '2026-12-01T00:00:00.000Z' } }] },
          })),
        },
      },
    },
  }
  return { agent: agent as unknown as Agent, getDelegationToken }
}

/** 持ち主の PDS・書いた人の PDS (fetch) の偽物 */
const authorized: { delegationToken: string; credentialKey: string }[] = []
const reads: { url: string; authorization: string }[] = []
/** credential を断るスペース (外された・消された) と、読み取りに失敗する書いた人 */
const revokedSpaces = new Set<string>()
const brokenRepos = new Set<string>()

beforeEach(() => {
  authorized.length = 0
  reads.length = 0
  revokedSpaces.clear()
  brokenRepos.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: URL | string, init?: RequestInit) => {
      const url = new URL(String(input))
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
      if (url.pathname.endsWith('com.atproto.space.authorizeSpaceSync')) {
        const body = JSON.parse(String(init?.body)) as { space: string; delegationToken: string; credentialKey: string }
        if (revokedSpaces.has(body.space)) return json({ error: 'SpaceNotFound', message: 'not found' }, 400)
        authorized.push({ delegationToken: body.delegationToken, credentialKey: body.credentialKey })
        return json({ credential: `cred-for-${body.delegationToken}` })
      }
      if (url.pathname.endsWith('com.atproto.space.listRecords')) {
        const headers = (init?.headers ?? {}) as Record<string, string>
        reads.push({ url: url.href, authorization: headers.authorization ?? '' })
        if (brokenRepos.has(url.searchParams.get('repo') ?? '')) throw new TypeError('Failed to fetch')
        return json({ records: [{ rkey: '3mfriend', value: { text: '友だちの投稿', createdAt: NOW, extra: 'x' } }] })
      }
      return json({ error: 'NotFound' }, 404)
    }),
  )
})

const circle = (owner: string) => parseSharedRef(`at:space/${owner}/${CIRCLE_SPACE_TYPE}/friends`)!
const joined = (owner: string): JoinedSpace => ({ ref: circle(owner).ref, type: CIRCLE_SPACE_TYPE, authority: owner, joinedAt: NOW })

describe('credential はアカウントごと', () => {
  it('アカウントを切り替えたら、前のアカウントの credential・鍵を使わない', async () => {
    const a = fakeAgent(A)
    const b = fakeAgent(B)
    const ref = circle(OWNER)
    await listSharedRecords(a.agent, A, ref, OWNER, CIRCLE_COLLECTIONS.post)
    // A でもう一度読んでも credential は取り直さない
    await listSharedRecords(a.agent, A, ref, OWNER, CIRCLE_COLLECTIONS.post)
    expect(a.getDelegationToken).toHaveBeenCalledTimes(1)
    // B に切り替えて同じスペースを読むと、B の Agent で取り直す
    await listSharedRecords(b.agent, B, ref, OWNER, CIRCLE_COLLECTIONS.post)
    expect(b.getDelegationToken).toHaveBeenCalledTimes(1)
    expect(authorized.map((x) => x.delegationToken)).toEqual([`deleg-${A}`, `deleg-${B}`])
    // 鍵もアカウントごとに別 (同じ端末の別アカウントだと結びつけられないように)
    expect(authorized[0]!.credentialKey).not.toBe(authorized[1]!.credentialKey)
    expect(reads.map((r) => r.authorization)).toEqual([
      `Atproto-Space-Credential cred-for-deleg-${A}`,
      `Atproto-Space-Credential cred-for-deleg-${A}`,
      `Atproto-Space-Credential cred-for-deleg-${B}`,
    ])
  })
})

describe('親しい友だちの読み込み (#220)', () => {
  it('自分の投稿と参加した親しい友だちの投稿を新しい順に。外されたもの・読めなかった人を分ける', async () => {
    const { agent } = fakeAgent(A, { ownCircle: true })
    const revokedOwner = 'did:plc:rrrrrrrrrrrrrrrrrrrrrrrr'
    revokedSpaces.add(circle(revokedOwner).ref)
    brokenRepos.add(OTHER)
    const feed = await loadCircleFeed(agent, A, [joined(OWNER), joined(revokedOwner), joined(OTHER)])
    expect(feed.ownExists).toBe(true)
    expect(feed.posts.map((p) => [p.author, p.text])).toEqual([
      [OWNER, '友だちの投稿'],
      [A, '自分の投稿'],
    ])
    // 知らない項目は捨てる
    expect(Object.keys(feed.posts[0]!).sort()).toEqual(['author', 'createdAt', 'rkey', 'text'])
    expect(feed.revoked.map((r) => r.authority)).toEqual([revokedOwner])
    expect(feed.failed).toBe(1)
  })

  it('自分が持ち主の参照や、親しい友だち以外の参加の記録は読まない', async () => {
    const { agent } = fakeAgent(B)
    const feed = await loadCircleFeed(agent, B, [joined(B), { ...joined(OWNER), type: 'org.forza7.redocean.group' }])
    expect(feed.posts).toEqual([])
    expect(reads).toEqual([])
  })
})
