import type { OAuthClientMetadataInput } from '@atproto/oauth-client-browser'

/**
 * OAuth ログインの設定 (軽い部分だけ。OAuth クライアント本体は lib/oauth.ts で遅延読み込みする)
 */

export const PRODUCTION_ORIGIN = 'https://redocean.forza7.org'

/**
 * 要求する権限。
 * - transition:generic: アプリパスワードと同等 (投稿・設定など)
 * - transition:chat.bsky: DM
 */
export const OAUTH_SCOPE = 'atproto transition:generic transition:chat.bsky'

/** public/client-metadata.json と同じ内容 (テストで一致を確かめる) */
export const CLIENT_METADATA: OAuthClientMetadataInput = {
  client_id: `${PRODUCTION_ORIGIN}/client-metadata.json`,
  client_name: 'redocean',
  client_uri: `${PRODUCTION_ORIGIN}/`,
  logo_uri: `${PRODUCTION_ORIGIN}/img/icons/android-chrome-192x192.png`,
  policy_uri: `${PRODUCTION_ORIGIN}/privacypolicy`,
  redirect_uris: [`${PRODUCTION_ORIGIN}/`],
  scope: OAUTH_SCOPE,
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
  token_endpoint_auth_method: 'none',
  application_type: 'web',
  dpop_bound_access_tokens: true,
}

/** ハンドルの解決に使うサービス (公開 AppView) */
export const HANDLE_RESOLVER = 'https://public.api.bsky.app'

type Location = { origin: string; hostname: string }

/**
 * 開発用のループバック クライアントを使うか。
 * 戻り先は 127.0.0.1 でなければならず、ログインを始めた画面と戻り先のオリジンが同じでないと
 * (localhost から始めると IndexedDB の state が見えず) 失敗するため、127.0.0.1 で開いたときだけ使う。
 */
export function isLoopback(location: Location): boolean {
  return location.hostname === '127.0.0.1'
}

/** このオリジンで OAuth ログインを使えるか */
export function oauthAvailable(location: Location = window.location): boolean {
  return location.origin === PRODUCTION_ORIGIN || isLoopback(location)
}

/**
 * ログイン後に開くアプリ内のパスとして安全か。
 * "//evil.example" や "/\\evil.example" (ブラウザは // と解釈する) など、他のオリジンへ出るものは拒否する。
 */
export function safeRedirectPath(value: unknown, fallback = '/home'): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  try {
    const base = 'https://redocean.invalid'
    return new URL(value, base).origin === base ? value : fallback
  } catch {
    return fallback
  }
}
