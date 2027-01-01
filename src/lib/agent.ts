import { Agent, AtpAgent, BSKY_LABELER_DID } from '@atproto/api'
import type { AtpSessionData, AtpSessionEvent } from '@atproto/api'
import type { OAuthSession } from '@atproto/oauth-client-browser'
import { useAccountsStore } from '@/stores/accounts'
import { asError, isSignedIn } from '@/types'
import { didDocumentUrl, pdsEndpointFromDidDoc } from '@/lib/identity'
import { fetchLimited } from '@/lib/limitedFetch'
import { runLogoutHooks } from '@/lib/logoutHooks'

// Bluesky 公式モデレーションラベラーを既定で有効にする (公式クライアントと同じ挙動)
Agent.configure({ appLabelers: [BSKY_LABELER_DID] })

export const DEFAULT_SERVICE = 'https://bsky.social'
const PUBLIC_APPVIEW = 'https://public.api.bsky.app'

/**
 * DID -> Agent。
 * アプリパスワードのアカウントは AtpAgent、OAuth のアカウントは OAuthSession を使う Agent。
 * 画面側は共通の Agent として扱う (did は agent.did / agent.assertDid で得る)。
 */
const agents = new Map<string, Agent>()

/** OAuth のモジュールは大きいので、必要になったときだけ読み込む */
const loadOAuth = () => import('@/lib/oauth')

/**
 * @param knownDid 再開時など、事前に分かっている DID。
 *   SDK は失効時に session を undefined にしてから 'expired' を通知するため、
 *   どのアカウントが失効したかをクロージャで保持しておく。
 */
function createAgent(service: string, knownDid?: string): AtpAgent {
  const accounts = useAccountsStore()
  let did = knownDid
  const agent: AtpAgent = new AtpAgent({
    service,
    persistSession: (event: AtpSessionEvent, session: AtpSessionData | undefined) => {
      if ((event === 'create' || event === 'update') && session) {
        did = session.did
        accounts.setSession(session.did, { ...session })
      } else if (event === 'expired' || event === 'create-failed') {
        if (did) {
          accounts.clearSession(did)
          runLogoutHooks(did)
          if (agents.get(did) === agent) agents.delete(did)
        }
      }
    },
  })
  return agent
}

/** 入力値の正規化: "@alice.bsky.social" -> "alice.bsky.social" */
export function normalizeIdentifier(identifier: string): string {
  return identifier.trim().replace(/^@/, '')
}

/** ハンドル・DID document を引くときの時間切れと大きさの上限 (DID document は通常 数 KB) */
const RESOLVE_LIMITS = { timeoutMs: 15_000, maxBytes: 256 * 1024 }

/** DID -> PDS の URL (動画のアップロード・ダウンロードで何度も引くため、ページを開いている間だけ覚える) */
const pdsCache = new Map<string, string>()

/**
 * ハンドル / DID から、そのアカウントが所属する PDS の URL を解決する。
 * (atproto の identity 仕様: handle -> DID -> DID document の #atproto_pds サービス)
 */
export async function resolvePds(identifier: string): Promise<string> {
  const id = normalizeIdentifier(identifier)
  let did = id
  if (!id.startsWith('did:')) {
    if (id.includes('@')) {
      // メールアドレスでのログインは PDS を特定できないため既定サーバに問い合わせる
      return DEFAULT_SERVICE
    }
    const url = new URL('/xrpc/com.atproto.identity.resolveHandle', PUBLIC_APPVIEW)
    url.searchParams.set('handle', id)
    const res = await fetchLimited(url, {}, RESOLVE_LIMITS)
    if (!res.ok) {
      throw new Error(`Unable to resolve handle: ${id}`)
    }
    did = (JSON.parse(res.text) as { did: string }).did
  }
  const cached = pdsCache.get(did)
  if (cached) return cached
  // did:web の取りに行く先は他人が決めたホストなので、応答を返さない・巨大な応答でも止まるようにする (再レビューの指摘)
  const res = await fetchLimited(didDocumentUrl(did), {}, RESOLVE_LIMITS)
  if (!res.ok) {
    throw new Error(`Unable to resolve DID document: ${did}`)
  }
  let doc: unknown
  try {
    doc = JSON.parse(res.text)
  } catch {
    throw new Error(`Unable to resolve DID document: ${did}`)
  }
  const pds = pdsEndpointFromDidDoc(doc, did)
  if (!pds) {
    throw new Error(`PDS not found for ${did}`)
  }
  pdsCache.set(did, pds)
  return pds
}

export interface LoginParams {
  service?: string | null
  identifier: string
  password: string
  authFactorToken?: string
}

/**
 * アプリパスワードでログインする。サーバ未指定時はハンドルから PDS を解決する。
 * アクティブなアカウントの切り替えは呼び出し側 (lib/session.ts の activateAccount) で行う。
 * 2 段階認証が必要な場合は error.error === 'AuthFactorTokenRequired' が投げられる。
 */
export async function login({ service, identifier, password, authFactorToken }: LoginParams): Promise<AtpAgent> {
  const accounts = useAccountsStore()
  const id = normalizeIdentifier(identifier)
  const serviceUrl = service?.trim() || (await resolvePds(id).catch(() => DEFAULT_SERVICE))
  const agent = createAgent(serviceUrl)
  await agent.login({
    identifier: id,
    password,
    authFactorToken: authFactorToken || undefined,
  })
  const session = agent.session!
  // 同じアカウントに OAuth でもログインしていた場合は、そのセッションを取り消す
  if (accounts.accounts.find((a) => a.did === session.did)?.oauth) await revokeOAuthQuietly(session.did)
  accounts.upsertAccount({
    did: session.did,
    handle: session.handle,
    service: serviceUrl,
    session: { ...session },
    oauth: false,
  })
  goneDuringCallback?.delete(session.did)
  agents.set(session.did, agent)
  try {
    const { data } = await agent.getProfile({ actor: session.did })
    accounts.setProfile(session.did, data)
  } catch {
    // プロフィール未作成のアカウントでもログイン自体は成功させる
  }
  return agent
}

/** 認証情報そのものが無効になったことを示すエラーか (ネットワークエラーとは区別する) */
function isAuthError(e: unknown): boolean {
  const err = asError(e)
  return (
    err.status === 400 ||
    err.status === 401 ||
    err.error === 'ExpiredToken' ||
    err.error === 'InvalidToken' ||
    err.error === 'AuthenticationRequired' ||
    err.error === 'AccountTakedown'
  )
}

/**
 * 保存済みセッションから再開する。
 * オフライン等で失敗した場合も Agent は登録したままにし (保存済みトークンで後から通信できる)、
 * 認証エラーのときだけセッションを破棄する。
 */
export async function resume(did: string | null): Promise<Agent | null> {
  if (!did) return null
  const accounts = useAccountsStore()
  const account = accounts.accounts.find((a) => a.did === did)
  if (!account || !(account.session || account.oauth)) {
    return null
  }
  const existing = agents.get(did)
  if (existing) {
    return existing
  }
  if (account.oauth) return resumeOAuth(did)
  const session = account.session
  if (!session) return null
  const agent = createAgent(account.service || DEFAULT_SERVICE, did)
  agents.set(did, agent)
  try {
    await agent.resumeSession(session)
    return agent
  } catch (e) {
    if (isAuthError(e)) {
      agents.delete(did)
      accounts.clearSession(did)
    }
    throw e
  }
}

export async function logout(did: string): Promise<void> {
  const accounts = useAccountsStore()
  const agent = agents.get(did)
  const account = accounts.accounts.find((a) => a.did === did)
  try {
    if (agent instanceof AtpAgent) await agent.logout()
  } catch {
    // サーバ側でセッションが既に無効でもローカルの情報は消す
  }
  // OAuth のセッション (IndexedDB) は、フラグが消えていても残っている可能性があるので必ず取り消す
  if (account?.oauth || !(agent instanceof AtpAgent)) await revokeOAuthQuietly(did)
  agents.delete(did)
  accounts.clearSession(did)
  // メモリに持っている、そのアカウントのスペースの状態 (非公開のブックマーク・credential・鍵) を消す (#226)
  runLogoutHooks(did)
  if (accounts.activeDid === did) {
    accounts.setActive(accounts.accounts.find(isSignedIn)?.did ?? null)
  }
}

/** アクティブアカウントの Agent を返す。未ログインなら例外。 */
export function useAgent(): Agent {
  const accounts = useAccountsStore()
  const agent = accounts.activeDid ? agents.get(accounts.activeDid) : undefined
  if (!agent) {
    throw new Error('Not logged in')
  }
  return agent
}

/** 指定したアカウントがログインしていない (ログアウト・削除・セッションの失効) */
export class NotSignedInError extends Error {
  constructor(readonly did: string) {
    super('Not signed in')
    this.name = 'NotSignedInError'
  }
}

/**
 * 指定したアカウントの Agent を返す。表示中のアカウントは切り替えない (#106・#177・#103)。
 * 保存済みのセッション (アプリパスワードは accounts ストア、OAuth は SDK の IndexedDB) をそのまま使い、
 * 新しい場所にトークンを保存しない。トークンの更新・失効は resume と同じく SDK と persistSession が扱う
 * (失効したらそのアカウントはログアウト扱いになる)。
 * ログインしていないアカウント、または取り違え (Agent の DID が違う) は NotSignedInError。
 */
export async function agentFor(did: string): Promise<Agent> {
  const accounts = useAccountsStore()
  const account = accounts.accounts.find((a) => a.did === did)
  if (!account || !isSignedIn(account)) throw new NotSignedInError(did)
  let agent: Agent | null
  try {
    agent = await resume(did)
  } catch (e) {
    // 再開でセッションの失効が分かったときは、ログインしていない扱いにする (オフラインなどはそのまま投げる)
    if (!isSignedIn(accounts.accounts.find((a) => a.did === did))) throw new NotSignedInError(did)
    throw e
  }
  if (!agent || agent.did !== did) throw new NotSignedInError(did)
  return agent
}

export function hasAgent(): boolean {
  const accounts = useAccountsStore()
  return Boolean(accounts.activeDid && agents.has(accounts.activeDid))
}

// ---- OAuth ----

let oauthHandlerRegistered = false

/** 認可画面からの応答を処理している間に、失効を知らされたアカウント (処理中でなければ null) */
let goneDuringCallback: Set<string> | null = null

/** OAuth のセッションが失効・取り消しされた: ログアウト扱いにする */
function oauthSessionGone(did: string) {
  runLogoutHooks(did)
  if (goneDuringCallback) goneDuringCallback.add(did)
  else useAccountsStore().clearSession(did)
}

/**
 * 認可画面からの応答を処理する。
 * 同じアカウントでログインし直すと、SDK は新しいセッションを保存する前に古いセッションを取り消し、失効を知らせてくる。
 * そこでログアウト扱いにすると、成功したのに「有効期限が切れました」と出るため、結果が出るまで待つ (#273)。
 * その間に新しいログインを登録したアカウントは、登録したときに goneDuringCallback から外す。
 */
async function withOAuthCallback<T>(run: () => Promise<T>): Promise<T> {
  if (goneDuringCallback) return run()
  const gone = (goneDuringCallback = new Set<string>())
  try {
    return await run()
  } finally {
    goneDuringCallback = null
    for (const did of gone) useAccountsStore().clearSession(did)
  }
}

async function oauthModule() {
  const mod = await loadOAuth()
  if (!oauthHandlerRegistered) {
    oauthHandlerRegistered = true
    // 失効・取り消しされた OAuth セッションはログアウト扱いにする
    mod.onOAuthSessionDeleted((did) => {
      agents.delete(did)
      oauthSessionGone(did)
    })
  }
  return mod
}

/** 同じアカウントの再開が重なったときに 1 つにまとめる */
const resuming = new Map<string, Promise<Agent>>()

function resumeOAuth(did: string): Promise<Agent> {
  let pending = resuming.get(did)
  if (!pending) {
    pending = (async () => {
      const mod = await oauthModule()
      try {
        const session = await mod.restoreOAuthSession(did)
        const agent = new Agent(session)
        agents.set(did, agent)
        return agent
      } catch (e) {
        // セッションが失効・取り消しされた場合だけログアウト扱いにする。
        // オフラインやサーバの一時的な不調ではログイン状態を残し、次の遷移で再試行する。
        if (mod.isOAuthSessionGone(e)) oauthSessionGone(did)
        throw e
      }
    })().finally(() => resuming.delete(did))
    resuming.set(did, pending)
  }
  return pending
}

async function revokeOAuthQuietly(did: string) {
  try {
    await (await oauthModule()).revokeOAuthSession(did)
  } catch {
    // OAuth のセッションがない・取り消し済みでもよい
  }
}

/**
 * Bluesky の画面で許可してもらう OAuth ログインを始める (このページから移動する)
 * @param withSpaces スペースを使う機能の権限も求める (#217〜#221)
 */
export async function loginWithOAuth(handle: string, redirectAfter: string, locale: string, withSpaces = false): Promise<void> {
  const mod = await oauthModule()
  return mod.startOAuthLogin(normalizeIdentifier(handle), redirectAfter, locale, withSpaces)
}

/**
 * スペースを使う権限の状態 (#217〜#221)。
 * - granted: OAuth で同意済み
 * - needsConsent: OAuth だが、スペースの権限に同意していない (同意し直しが要る)
 * - password: アプリパスワードのログイン (権限は PDS 次第。使えなければ API がエラーを返す)
 */
export type SpaceConsent = 'granted' | 'needsConsent' | 'password'

export async function spaceConsent(did: string): Promise<SpaceConsent> {
  const agent = await agentFor(did)
  if (agent instanceof AtpAgent) return 'password'
  const mod = await oauthModule()
  const { hasSpaceScopes } = await import('@/lib/space')
  try {
    const session = await mod.restoreOAuthSession(did)
    return hasSpaceScopes(await mod.grantedOAuthScope(session), did) ? 'granted' : 'needsConsent'
  } catch {
    return 'needsConsent'
  }
}

/**
 * OAuth の認可画面から戻ってきたときの処理。アカウントを登録して DID と戻り先を返す。
 * 戻りでなければ null。
 */
export async function handleOAuthCallback(): Promise<{ did: string; redirect: string } | null> {
  if (!/[#?&](code|error)=/.test(window.location.hash + window.location.search)) return null
  const mod = await oauthModule()
  return withOAuthCallback(async () => {
    const result = await mod.completeOAuthCallback()
    return result && finishOAuthLogin(mod, result)
  })
}

/** Android アプリ版: アプリに戻ってきた OAuth の応答でログインする (#137) */
export async function handleAppOAuthCallback(params: URLSearchParams): Promise<{ did: string; redirect: string }> {
  const mod = await oauthModule()
  return withOAuthCallback(async () => finishOAuthLogin(mod, await mod.completeAppOAuthCallback(params)))
}

async function finishOAuthLogin(
  mod: Awaited<ReturnType<typeof oauthModule>>,
  { session, redirect }: { session: OAuthSession; redirect: string },
): Promise<{ did: string; redirect: string }> {
  const agent = new Agent(session)
  const did = session.did
  const accounts = useAccountsStore()
  const existing = accounts.accounts.find((a) => a.did === did)
  // 同じアカウントにアプリパスワードでもログインしていた場合は、そのセッションを終了する
  if (existing?.session) {
    const previous = agents.get(did)
    if (previous instanceof AtpAgent) await previous.logout().catch(() => undefined)
  }
  agents.set(did, agent)
  accounts.upsertAccount({
    did,
    handle: existing?.handle ?? did,
    service: await mod.oauthServiceUrl(session),
    oauth: true,
    session: undefined,
  })
  goneDuringCallback?.delete(did)
  try {
    const { data } = await agent.getProfile({ actor: did })
    accounts.setProfile(did, data)
  } catch {
    // プロフィール未作成でもログインは成功させる
  }
  return { did, redirect }
}
