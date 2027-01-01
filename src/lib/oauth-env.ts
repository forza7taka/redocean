import type { OAuthClientMetadataInput } from '@atproto/oauth-client-browser'
import { IS_NATIVE_APP } from '@/lib/platform'
import { SPACE_SCOPES } from '@/lib/space'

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

/**
 * スペースを使う機能 (#217〜#221) をオンにしたときに求める権限 (OAUTH_SCOPE + スペースの権限)。
 * transition:generic ではスペースに触れないため、別に求める。
 * ふだんのログインでは求めない (同意画面を重くしないため・スペースを知らない古い PDS でログインできなくならないため)。
 */
export const OAUTH_SCOPE_WITH_SPACES = [OAUTH_SCOPE, ...SPACE_SCOPES].join(' ')

/** public/client-metadata.json と同じ内容 (テストで一致を確かめる) */
export const CLIENT_METADATA: OAuthClientMetadataInput = {
  client_id: `${PRODUCTION_ORIGIN}/client-metadata.json`,
  client_name: 'redocean',
  client_uri: `${PRODUCTION_ORIGIN}/`,
  logo_uri: `${PRODUCTION_ORIGIN}/img/icons/android-chrome-192x192.png`,
  policy_uri: `${PRODUCTION_ORIGIN}/privacypolicy`,
  redirect_uris: [`${PRODUCTION_ORIGIN}/`],
  // 求めてよい権限の上限。実際に求める権限は startOAuthLogin で選ぶ
  scope: OAUTH_SCOPE_WITH_SPACES,
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
  token_endpoint_auth_method: 'none',
  application_type: 'web',
  dpop_bound_access_tokens: true,
}

/**
 * アプリ版 (Android・iOS) の戻り先 (#137・#270)。AT Protocol の仕様で、独自スキームは client_id のホスト名を逆順にしたもの
 * (redocean.forza7.org → org.forza7.redocean) で、コロンのあとはスラッシュ 1 つにする。
 */
export const APP_REDIRECT_URI = 'org.forza7.redocean:/callback'

/** アプリ版の client metadata。先に Android 版で公開した client-metadata-android.json を iOS 版でも使う (そのファイルと同じ内容。テストで一致を確かめる) */
export const APP_CLIENT_METADATA: OAuthClientMetadataInput = {
  ...CLIENT_METADATA,
  client_id: `${PRODUCTION_ORIGIN}/client-metadata-android.json`,
  redirect_uris: [APP_REDIRECT_URI],
  application_type: 'native',
}

/**
 * アプリに戻ってきた URL (org.forza7.redocean:/callback#state=...&code=...) から OAuth の応答を取り出す。
 * 戻り先と違う URL、応答を含まない URL は null。
 */
export function parseAppCallbackUrl(url: string): URLSearchParams | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const expected = new URL(APP_REDIRECT_URI)
  if (parsed.protocol !== expected.protocol || parsed.pathname !== expected.pathname || parsed.host !== '') return null
  // 応答は fragment (#) で返る (responseMode: 'fragment')
  const params = new URLSearchParams(parsed.hash.slice(1))
  if (!params.has('state') || !(params.has('code') || params.has('error'))) return null
  return params
}

/**
 * この端末に記録のない state の応答か (OAuth クライアントが "Unknown authorization session" で拒否したもの)。
 * 処理済みの戻り (state はクライアントが処理時に消す) や、ほかから送られた偽の応答がこれに当たる。
 */
export function isUnknownOAuthState(e: unknown): boolean {
  return e instanceof Error && /^Unknown authorization session\b/.test(e.message)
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

/** このオリジンで OAuth ログインを使えるか (アプリ版は外部のブラウザでログインして戻る。#137) */
export function oauthAvailable(location: Location = window.location, nativeApp = IS_NATIVE_APP): boolean {
  return nativeApp || location.origin === PRODUCTION_ORIGIN || isLoopback(location)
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
