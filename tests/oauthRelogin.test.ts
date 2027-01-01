import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { watch } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAccountsStore } from '@/stores/accounts'
import { onLogout } from '@/lib/logoutHooks'

const ME = 'did:plc:me'
const OTHER = 'did:plc:other'
const sdk = vi.hoisted(() => ({ deleted: (_: string) => {}, callback: async (): Promise<unknown> => null }))
vi.mock('@/lib/oauth', () => ({
  onOAuthSessionDeleted: (handler: (did: string) => void) => (sdk.deleted = handler),
  completeAppOAuthCallback: () => sdk.callback(),
  oauthServiceUrl: async () => 'https://pds.test',
}))

const session = (did: string) => ({
  session: { did, fetchHandler: async () => new Response('{}', { status: 500 }) },
  redirect: '/home',
})

describe('OAuth でログインし直したとき (#273)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const accounts = useAccountsStore()
    for (const did of [ME, OTHER])
      accounts.upsertAccount({ did, handle: did, service: 'https://pds.test', oauth: true, session: undefined })
    accounts.setActive(ME)
  })

  async function run(callback: () => Promise<unknown>) {
    const { handleAppOAuthCallback } = await import('@/lib/agent')
    const accounts = useAccountsStore()
    const seen: boolean[] = []
    watch(
      () => accounts.isLoggedIn,
      (v) => seen.push(v),
      { flush: 'sync' },
    )
    sdk.callback = callback
    const result = await handleAppOAuthCallback(new URLSearchParams()).catch((e: Error) => e.message)
    return { accounts, seen, result }
  }
  const signedIn = (did: string) => useAccountsStore().accounts.find((a) => a.did === did)?.oauth

  it('古いセッションの取り消しを知らされても、一度もログアウト扱いにしない。メモリの後始末はする', async () => {
    const forgotten: string[] = []
    onLogout((did) => forgotten.push(did))
    const { seen, result } = await run(async () => {
      sdk.deleted(ME)
      return session(ME)
    })
    expect(result).toEqual({ did: ME, redirect: '/home' })
    expect(seen).toEqual([])
    expect(signedIn(ME)).toBe(true)
    expect(forgotten).toEqual([ME])
  })

  it('取り消しのあとで失敗したら、ログアウト扱いにする', async () => {
    const { seen, result } = await run(async () => {
      sdk.deleted(ME)
      throw new Error('失敗')
    })
    expect(result).toBe('失敗')
    expect(seen).toEqual([false])
    expect(signedIn(ME)).toBe(false)
  })

  it('その間に失効したほかのアカウントは、ログアウト扱いにする', async () => {
    await run(async () => {
      sdk.deleted(OTHER)
      return session(ME)
    })
    expect([signedIn(ME), signedIn(OTHER)]).toEqual([true, false])
  })

  it('応答の処理が 2 つ重なっても、成功したアカウントをあとからログアウト扱いにしない', async () => {
    const { handleAppOAuthCallback } = await import('@/lib/agent')
    let fail = (_: Error) => {}
    sdk.callback = () => new Promise((_, reject) => (fail = reject))
    const first = handleAppOAuthCallback(new URLSearchParams()).catch((e: Error) => e.message)
    await new Promise((r) => setTimeout(r))
    sdk.callback = async () => {
      sdk.deleted(ME)
      return session(ME)
    }
    await handleAppOAuthCallback(new URLSearchParams())
    fail(new Error('遅れて失敗'))
    expect(await first).toBe('遅れて失敗')
    expect(signedIn(ME)).toBe(true)
  })

  it('いまと同じ画面に戻るときは、画面を作り直す', async () => {
    const { openAfterLogin } = await import('@/lib/nativeApp')
    const router = createRouter({
      history: createMemoryHistory(),
      routes: ['login', 'friends', 'home'].map((name) => ({ name, path: `/${name}`, component: {} })),
    })
    await router.push('/friends')
    const visited: unknown[] = []
    router.afterEach((to) => void visited.push(to.name))
    await openAfterLogin(router, '/friends')
    await openAfterLogin(router, '/home')
    expect(visited).toEqual(['login', 'friends', 'home'])
  })

  it('終わったあとの失効は、これまでどおりすぐログアウト扱いにする', async () => {
    const { seen } = await run(async () => session(ME))
    sdk.deleted(ME)
    expect(seen).toEqual([false])
  })
})
