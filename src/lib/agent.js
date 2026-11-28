import { AtpAgent, BSKY_LABELER_DID } from '@atproto/api'
import { useAccountsStore } from '@/stores/accounts'

// Bluesky 公式モデレーションラベラーを既定で有効にする (公式クライアントと同じ挙動)
AtpAgent.configure({ appLabelers: [BSKY_LABELER_DID] })

export const DEFAULT_SERVICE = 'https://bsky.social'
const PUBLIC_APPVIEW = 'https://public.api.bsky.app'

/** DID -> AtpAgent */
const agents = new Map()

function createAgent(service) {
  const accounts = useAccountsStore()
  const agent = new AtpAgent({
    service,
    // @atproto/api がトークンの更新・失効を通知してくる
    persistSession: (event, session) => {
      if ((event === 'create' || event === 'update') && session) {
        accounts.setSession(session.did, { ...session })
      } else if (event === 'expired' || event === 'create-failed') {
        const did = session?.did ?? agent.session?.did
        if (did) {
          accounts.clearSession(did)
          agents.delete(did)
        }
      }
    },
  })
  return agent
}

/** 入力値の正規化: "@alice.bsky.social" -> "alice.bsky.social" */
export function normalizeIdentifier(identifier) {
  return identifier.trim().replace(/^@/, '')
}

/**
 * ハンドル / DID から、そのアカウントが所属する PDS の URL を解決する。
 * (atproto の identity 仕様: handle -> DID -> DID document の #atproto_pds サービス)
 */
export async function resolvePds(identifier) {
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
    did = (await res.json()).did
  }
  let docUrl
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
  const doc = await res.json()
  const pds = doc.service?.find((s) => s.id === '#atproto_pds' || s.id === `${did}#atproto_pds`)
  if (!pds?.serviceEndpoint || !/^https:\/\//.test(pds.serviceEndpoint)) {
    throw new Error(`PDS not found for ${did}`)
  }
  return pds.serviceEndpoint
}

/**
 * アプリパスワードでログインする。サーバ未指定時はハンドルから PDS を解決する。
 * 2 段階認証が必要な場合は error.error === 'AuthFactorTokenRequired' が投げられる。
 */
export async function login({ service, identifier, password, authFactorToken }) {
  const accounts = useAccountsStore()
  const id = normalizeIdentifier(identifier)
  const serviceUrl = service?.trim() || (await resolvePds(id).catch(() => DEFAULT_SERVICE))
  const agent = createAgent(serviceUrl)
  await agent.login({
    identifier: id,
    password,
    authFactorToken: authFactorToken || undefined,
  })
  const session = agent.session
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

/** 保存済みセッションから再開する。失敗時はセッションを破棄して null を返す。 */
export async function resume(did) {
  const accounts = useAccountsStore()
  const account = accounts.accounts.find((a) => a.did === did)
  if (!account?.session) {
    return null
  }
  if (agents.has(did)) {
    return agents.get(did)
  }
  const agent = createAgent(account.service || DEFAULT_SERVICE)
  try {
    await agent.resumeSession(account.session)
    agents.set(did, agent)
    return agent
  } catch (e) {
    // ネットワークエラー以外 (トークン失効など) はセッションを破棄
    if (e?.status && e.status < 500) {
      accounts.clearSession(did)
    }
    throw e
  }
}

export async function switchAccount(did) {
  const accounts = useAccountsStore()
  const agent = await resume(did)
  if (agent) {
    accounts.setActive(did)
  }
  return agent
}

export async function logout(did) {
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
export function useAgent() {
  const accounts = useAccountsStore()
  const agent = agents.get(accounts.activeDid)
  if (!agent) {
    throw new Error('Not logged in')
  }
  return agent
}

export function hasAgent() {
  const accounts = useAccountsStore()
  return agents.has(accounts.activeDid)
}
