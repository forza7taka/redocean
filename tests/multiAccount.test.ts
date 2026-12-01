import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AtpSessionData } from '@atproto/api'
import { agentFor, NotSignedInError } from '@/lib/agent'
import { hasMultipleAccounts, otherSignedInAccounts, replaceIfDefault, signedInAccounts, targetProblem } from '@/lib/multiAccount'
import { interactionFromPrefs } from '@/lib/postGates'
import { useAccountsStore } from '@/stores/accounts'

const A = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa'
const B = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb'
const C = 'did:plc:cccccccccccccccccccccccc'
// agent.ts は Agent をモジュールの中で覚えるため、Agent を作るテストごとに別の DID を使う
const D = 'did:plc:dddddddddddddddddddddddd'
const E = 'did:plc:eeeeeeeeeeeeeeeeeeeeeeee'

const session = (did: string, handle: string): AtpSessionData => ({
  did,
  handle,
  accessJwt: 'access',
  refreshJwt: 'refresh-' + did,
  active: true,
})

describe('ログイン中のアカウントの判定', () => {
  const list = [
    { did: A, session: session(A, 'a.test') },
    { did: B, oauth: true },
    { did: C }, // ログアウト済み
  ]

  it('ログイン中だけを一覧の順で返す (アプリパスワード・OAuth の両方)', () => {
    expect(signedInAccounts(list).map((a) => a.did)).toEqual([A, B])
  })

  it('表示中のアカウントを除く', () => {
    expect(otherSignedInAccounts(list, A).map((a) => a.did)).toEqual([B])
    expect(otherSignedInAccounts(list, C).map((a) => a.did)).toEqual([A, B])
  })

  it('ログイン中が 2 つ以上のときだけ入口を出す', () => {
    expect(hasMultipleAccounts(list)).toBe(true)
    expect(hasMultipleAccounts([list[0]!, list[2]!])).toBe(false)
    expect(hasMultipleAccounts([])).toBe(false)
  })
})

describe('アカウントを替えたときの既定値', () => {
  it('前のアカウントの既定値のままなら、新しいアカウントの既定値にする', () => {
    expect(replaceIfDefault(['ja'], ['ja'], ['en'])).toEqual(['en'])
    const before = { reply: 'everyone', rules: [], disableQuotes: false }
    const after = { reply: 'nobody', rules: [], disableQuotes: true }
    expect(replaceIfDefault({ ...before }, before, after)).toEqual(after)
  })

  it('利用者が変えていたらそのまま残す', () => {
    expect(replaceIfDefault(['fr'], ['ja'], ['en'])).toEqual(['fr'])
    expect(replaceIfDefault([], ['ja'], ['en'])).toEqual([])
  })
})

describe('返信・引用先の判定 (投稿するアカウントで取り直した結果)', () => {
  it('見えない投稿は投稿させない', () => {
    expect(targetProblem(null, 'reply')).toBe('notFound')
    expect(targetProblem(undefined, 'quote')).toBe('notFound')
  })

  it('返信の制限・引用の制限', () => {
    expect(targetProblem({ viewer: { replyDisabled: true } }, 'reply')).toBe('replyDisabled')
    expect(targetProblem({ viewer: { replyDisabled: true } }, 'quote')).toBeNull()
    expect(targetProblem({ viewer: { embeddingDisabled: true } }, 'quote')).toBe('quoteDisabled')
    expect(targetProblem({ viewer: { embeddingDisabled: true } }, 'reply')).toBeNull()
    expect(targetProblem({ viewer: {} }, 'reply')).toBeNull()
    expect(targetProblem({}, 'quote')).toBeNull()
  })
})

describe('agentFor (表示中のアカウントを切り替えずに、別のアカウントの Agent を得る)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('登録されていない・ログアウトしたアカウントは NotSignedInError', async () => {
    const accounts = useAccountsStore()
    accounts.upsertAccount({ did: C, handle: 'c.test', service: 'https://pds.test' })
    await expect(agentFor(A)).rejects.toBeInstanceOf(NotSignedInError)
    await expect(agentFor(C)).rejects.toMatchObject({ name: 'NotSignedInError', did: C })
  })

  it('表示中ではないアカウントでも、保存済みのセッションで Agent を返す (表示中のアカウントは変えない)', async () => {
    const accounts = useAccountsStore()
    accounts.upsertAccount({ did: A, handle: 'a.test', service: 'https://pds.test', session: session(A, 'a.test') })
    accounts.upsertAccount({ did: B, handle: 'b.test', service: 'https://pds.test', session: session(B, 'b.test') })
    accounts.setActive(A)
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ...session(B, 'b.test'), accessJwt: 'access2', refreshJwt: 'refresh2' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const agent = await agentFor(B)
    expect(agent.did).toBe(B)
    expect(accounts.activeDid).toBe(A)
    // 更新したトークンは、もとの保存先 (accounts ストア) に入る
    expect(accounts.accounts.find((a) => a.did === B)?.session?.refreshJwt).toBe('refresh2')
    // 2 回目は同じ Agent を使う
    expect(await agentFor(B)).toBe(agent)
  })

  it('セッションが失効していたら、そのアカウントをログアウト扱いにして NotSignedInError', async () => {
    const accounts = useAccountsStore()
    accounts.upsertAccount({ did: A, handle: 'a.test', service: 'https://pds.test', session: session(A, 'a.test') })
    accounts.upsertAccount({ did: D, handle: 'd.test', service: 'https://pds.test', session: session(D, 'd.test') })
    accounts.setActive(A)
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'ExpiredToken', message: 'Token has expired' }), {
            status: 400,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    )
    await expect(agentFor(D)).rejects.toBeInstanceOf(NotSignedInError)
    expect(accounts.accounts.find((a) => a.did === D)?.session).toBeUndefined()
    expect(accounts.activeDid).toBe(A)
  })

  it('別のアカウントのセッションが返ってきたら使わない (取り違えの防止)', async () => {
    const accounts = useAccountsStore()
    accounts.upsertAccount({ did: E, handle: 'e.test', service: 'https://pds.test', session: session(E, 'e.test') })
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify(session(C, 'c.test')), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    )
    await expect(agentFor(E)).rejects.toThrow()
  })
})

describe('アカウントを替えたときの返信の制限 (#106)', () => {
  it('リストのルール (前のアカウントのリスト) は持ち越さない', () => {
    const list = 'at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/app.bsky.graph.list/3klist222222'
    const next = interactionFromPrefs({
      threadgateAllowRules: [{ $type: 'app.bsky.feed.threadgate#listRule', list }, { $type: 'app.bsky.feed.threadgate#followingRule' }],
    })
    expect(next.rules).toEqual(['following'])
    expect(JSON.stringify(next)).not.toContain(list)
  })
})
