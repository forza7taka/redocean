import {
  BrowserOAuthClient,
  TokenInvalidError,
  TokenRefreshError,
  TokenRevokedError,
  atprotoLoopbackClientMetadata,
} from '@atproto/oauth-client-browser'
import type { OAuthSession } from '@atproto/oauth-client-browser'
import { CLIENT_METADATA, HANDLE_RESOLVER, OAUTH_SCOPE, isLoopback, safeRedirectPath } from '@/lib/oauth-env'

/**
 * Bluesky (AT Protocol) の OAuth ログイン。
 * パスワード (アプリパスワード) を redocean に入力せず、Bluesky の画面で許可してもらう方式。
 *
 * - 本番 (https://redocean.forza7.org) は公開した client metadata (public/client-metadata.json) を client_id に使う。
 * - 開発 (127.0.0.1 / localhost) は AT Protocol の「ループバック クライアント」を使う (metadata の公開が不要)。
 * - それ以外のオリジン (プレビュー環境など) では OAuth は使えない (アプリパスワードでログインする)。
 *
 * このモジュールは大きいため、ログイン時・OAuth のアカウントの再開時だけ動的に読み込む。
 */

/**
 * 開発用 (127.0.0.1) のループバック クライアント。
 * client_id のクエリで戻り先と権限を宣言する (AT Protocol の仕様)。戻り先は 127.0.0.1 でなければならない。
 */
function loopbackMetadata() {
  const redirect = `http://127.0.0.1:${window.location.port || '80'}/`
  const clientId = `http://localhost?redirect_uri=${encodeURIComponent(redirect)}&scope=${encodeURIComponent(OAUTH_SCOPE)}`
  return atprotoLoopbackClientMetadata(clientId)
}

let client: Promise<BrowserOAuthClient> | null = null
let deletedHandler: ((did: string) => void) | null = null

/** セッションが失効・取り消しされたときの通知先 (lib/agent.ts が登録する) */
export function onOAuthSessionDeleted(handler: (did: string) => void) {
  deletedHandler = handler
}

export function getOAuthClient(): Promise<BrowserOAuthClient> {
  if (!client) {
    client = Promise.resolve(
      new BrowserOAuthClient({
        handleResolver: HANDLE_RESOLVER,
        clientMetadata: isLoopback(window.location) ? loopbackMetadata() : CLIENT_METADATA,
        responseMode: 'fragment',
        onSessionDeleted: (sub) => deletedHandler?.(sub),
      }),
    )
  }
  return client
}

/** Bluesky の認可画面へ移動する (戻ってきたら completeOAuthCallback で処理する) */
export async function startOAuthLogin(handle: string, redirectAfter: string, locale: string): Promise<never> {
  const c = await getOAuthClient()
  return c.signInRedirect(handle, {
    scope: OAUTH_SCOPE,
    // 戻ってきた後に開く画面 (アプリ内のパスのみ)
    state: safeRedirectPath(redirectAfter),
    ui_locales: locale,
  })
}

/**
 * 認可画面から戻ってきた URL (#state=...&code=...) を処理する。
 * OAuth の戻りでなければ null。
 */
export async function completeOAuthCallback(): Promise<{ session: OAuthSession; redirect: string } | null> {
  if (!/[#?&](code|error)=/.test(window.location.hash + window.location.search)) return null
  const c = await getOAuthClient()
  const params = c.readCallbackParams()
  if (!params) return null
  const result = await c.initCallback(params)
  const state = result.state ?? ''
  return { session: result.session, redirect: safeRedirectPath(state) }
}

export async function restoreOAuthSession(did: string): Promise<OAuthSession> {
  const c = await getOAuthClient()
  return c.restore(did)
}

export async function revokeOAuthSession(did: string): Promise<void> {
  const c = await getOAuthClient()
  await c.revoke(did)
}

/**
 * セッションそのものが使えなくなったエラーか (失効・取り消し・不正)。
 * ネットワークエラー (オフライン・サーバの一時的な不調) は含まない。その場合はログイン状態を残す。
 */
export function isOAuthSessionGone(e: unknown): boolean {
  return e instanceof TokenRefreshError || e instanceof TokenRevokedError || e instanceof TokenInvalidError
}

/** OAuth のセッションのアクセス先 (PDS の URL) */
export async function oauthServiceUrl(session: OAuthSession): Promise<string> {
  try {
    return (await session.getTokenInfo(false)).aud
  } catch {
    return session.serverMetadata.issuer
  }
}
