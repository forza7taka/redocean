import { AtpAgent, BSKY_LABELER_DID } from '@atproto/api'
import type { AtpSessionData, AtpSessionEvent } from '@atproto/api'
import { useAccountsStore } from '@/stores/accounts'
import { asError } from '@/types'

// Bluesky 公式モデレーションラベラーを既定で有効にする (公式クライアントと同じ挙動)
AtpAgent.configure({ appLabelers: [BSKY_LABELER_DID] })

export const DEFAULT_SERVICE = 'https://bsky.social'
const PUBLIC_APPVIEW = 'https://public.api.bsky.app'

/** DID -> AtpAgent */
const agents = new Map<string, AtpAgent>()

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

interface DidDocument {
  service?: { id: string; type: string; serviceEndpoint: string }[]
}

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
    const res = await fetch(url)
    if (!res.ok) {
      throw new Error(`Unable to resolve handle: ${id}`)
    }
    did = ((await res.json()) as { did: string }).did
  }
  let docUrl: string
  if (did.startsWith('did:plc:')) {
    docUrl = `https://plc.directory/${encodeURIComponent(did)}`
  } else if (did.startsWith('did:web:')) {
    const host = decodeURIComponent(did.slice('did:web:'.length))
    if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
      throw new Error(`Invalid did:web: ${did}`)
    }
    docUrl = `https://${host}/.well-known/did.json`
  } else {
    throw new Error(`Unsupported DID method: ${did}`)
  }
  const res = await fetch(docUrl)
  if (!res.ok) {
    throw new Error(`Unable to resolve DID document: ${did}`)
  }
  const doc = (await res.json()) as DidDocument
  const pds = doc.service?.find((s) => s.id === '#atproto_pds' || s.id === `${did}#atproto_pds`)
  if (!pds?.serviceEndpoint || !/^https:\/\//.test(pds.serviceEndpoint)) {
    throw new Error(`PDS not found for ${did}`)
  }
  return pds.serviceEndpoint
}

export interface LoginParams {
  service?: string | null
  identifier: string
  password: string
  authFactorToken?: string
}

/**
 * アプリパスワードでログインする。サーバ未指定時はハンドルから PDS を解決する。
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
  accounts.upsertAccount({
    did: session.did,
    handle: session.handle,
    service: serviceUrl,
    session: { ...session },
  })
  accounts.setActive(session.did)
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
export async function resume(did: string | null): Promise<AtpAgent | null> {
  if (!did) return null
  const accounts = useAccountsStore()
  const account = accounts.accounts.find((a) => a.did === did)
  if (!account?.session) {
    return null
  }
  const existing = agents.get(did)
  if (existing) {
    return existing
  }
  const agent = createAgent(account.service || DEFAULT_SERVICE, did)
  agents.set(did, agent)
  try {
    await agent.resumeSession(account.session)
    return agent
  } catch (e) {
    if (isAuthError(e)) {
      agents.delete(did)
      accounts.clearSession(did)
    }
    throw e
  }
}

export async function switchAccount(did: string): Promise<AtpAgent | null> {
  const accounts = useAccountsStore()
  const agent = await resume(did)
  if (agent) {
    accounts.setActive(did)
  }
  return agent
}

export async function logout(did: string): Promise<void> {
  const accounts = useAccountsStore()
  const agent = agents.get(did)
  try {
    await agent?.logout()
  } catch {
    // サーバ側でセッションが既に無効でもローカルの情報は消す
  }
  agents.delete(did)
  accounts.clearSession(did)
  if (accounts.activeDid === did) {
    accounts.setActive(accounts.accounts.find((a) => a.session)?.did ?? null)
  }
}

/** アクティブアカウントの Agent を返す。未ログインなら例外。 */
export function useAgent(): AtpAgent {
  const accounts = useAccountsStore()
  const agent = accounts.activeDid ? agents.get(accounts.activeDid) : undefined
  if (!agent) {
    throw new Error('Not logged in')
  }
  return agent
}

export function hasAgent(): boolean {
  const accounts = useAccountsStore()
  return Boolean(accounts.activeDid && agents.has(accounts.activeDid))
}
