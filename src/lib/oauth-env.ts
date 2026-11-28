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

export function isLoopback(location: Location): boolean {
  return ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
}

/** このオリジンで OAuth ログインを使えるか */
export function oauthAvailable(location: Location = window.location): boolean {
  return location.origin === PRODUCTION_ORIGIN || isLoopback(location)
}
