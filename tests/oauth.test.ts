import { describe, expect, it } from 'vitest'
import published from '../public/client-metadata.json'
import publishedAndroid from '../public/client-metadata-android.json'
import {
  ANDROID_CLIENT_METADATA,
  ANDROID_REDIRECT_URI,
  CLIENT_METADATA,
  OAUTH_SCOPE,
  PRODUCTION_ORIGIN,
  isUnknownOAuthState,
  oauthAvailable,
  parseAppCallbackUrl,
  safeRedirectPath,
} from '@/lib/oauth-env'
import { createPinia, setActivePinia } from 'pinia'
import { useAccountsStore } from '@/stores/accounts'
import { isSignedIn } from '@/types'
import type { AtpSessionData } from '@atproto/api'

describe('OAuth の設定', () => {
  it('公開する client-metadata.json とアプリ内の設定が一致する', () => {
    expect(published).toEqual(CLIENT_METADATA)
  })

  it('client_id は公開 URL、戻り先は本番のオリジン', () => {
    expect(CLIENT_METADATA.client_id).toBe(`${PRODUCTION_ORIGIN}/client-metadata.json`)
    expect(CLIENT_METADATA.redirect_uris).toEqual([`${PRODUCTION_ORIGIN}/`])
    expect(CLIENT_METADATA.token_endpoint_auth_method).toBe('none')
    expect(CLIENT_METADATA.dpop_bound_access_tokens).toBe(true)
  })

  it('投稿などと DM に必要な権限を要求する', () => {
    expect(OAUTH_SCOPE.split(' ')).toEqual(expect.arrayContaining(['atproto', 'transition:generic', 'transition:chat.bsky']))
  })

  it('本番と、開発時は 127.0.0.1 でのみ使える (localhost からは戻り先のオリジンが変わり失敗するため)', () => {
    expect(oauthAvailable({ origin: PRODUCTION_ORIGIN, hostname: 'redocean.forza7.org' })).toBe(true)
    expect(oauthAvailable({ origin: 'http://127.0.0.1:5173', hostname: '127.0.0.1' })).toBe(true)
    expect(oauthAvailable({ origin: 'http://localhost:5173', hostname: 'localhost' })).toBe(false)
    expect(oauthAvailable({ origin: 'https://example.com', hostname: 'example.com' })).toBe(false)
  })

  it('Android アプリ版 (WebView のオリジンは https://localhost) では、外部のブラウザでログインして戻る形で使う (#137)', () => {
    expect(oauthAvailable({ origin: 'https://localhost', hostname: 'localhost' }, true)).toBe(true)
    // ブラウザ版で https://localhost を開いた場合は使わない
    expect(oauthAvailable({ origin: 'https://localhost', hostname: 'localhost' }, false)).toBe(false)
  })
})

describe('Android アプリ版の OAuth (#137)', () => {
  it('公開する client-metadata-android.json とアプリ内の設定が一致する', () => {
    expect(publishedAndroid).toEqual(ANDROID_CLIENT_METADATA)
  })

  it('ネイティブアプリとして、client_id のホスト名を逆順にした独自スキームで戻る (AT Protocol の仕様)', () => {
    expect(ANDROID_CLIENT_METADATA.application_type).toBe('native')
    expect(ANDROID_CLIENT_METADATA.token_endpoint_auth_method).toBe('none')
    expect(ANDROID_CLIENT_METADATA.dpop_bound_access_tokens).toBe(true)
    const host = new URL(ANDROID_CLIENT_METADATA.client_id!).hostname
    expect(ANDROID_REDIRECT_URI).toBe(`${host.split('.').reverse().join('.')}:/callback`)
    expect(ANDROID_CLIENT_METADATA.redirect_uris).toEqual([ANDROID_REDIRECT_URI])
    // client_uri は client_id と同じオリジン
    expect(new URL(ANDROID_CLIENT_METADATA.client_uri!).origin).toBe(new URL(ANDROID_CLIENT_METADATA.client_id!).origin)
  })

  it('アプリに戻ってきた URL から応答を取り出す', () => {
    const params = parseAppCallbackUrl(`${ANDROID_REDIRECT_URI}#state=s1&iss=https%3A%2F%2Fbsky.social&code=c1`)
    expect(params?.get('state')).toBe('s1')
    expect(params?.get('code')).toBe('c1')
    expect(parseAppCallbackUrl(`${ANDROID_REDIRECT_URI}#state=s1&error=access_denied`)?.get('error')).toBe('access_denied')
  })

  it('戻り先と違う URL・応答のない URL は扱わない', () => {
    for (const url of [
      'org.forza7.redocean:/other#state=s&code=c',
      'org.forza7.redocean://evil/callback#state=s&code=c',
      'com.example.app:/callback#state=s&code=c',
      'https://redocean.forza7.org/callback#state=s&code=c',
      `${ANDROID_REDIRECT_URI}#code=c`,
      `${ANDROID_REDIRECT_URI}#state=s`,
      ANDROID_REDIRECT_URI,
      'not a url',
    ]) {
      expect(parseAppCallbackUrl(url), url).toBeNull()
    }
  })
})

describe('safeRedirectPath', () => {
  it('アプリ内のパスはそのまま', () => {
    expect(safeRedirectPath('/home')).toBe('/home')
    expect(safeRedirectPath('/profile/alice.bsky.social?tab=media')).toBe('/profile/alice.bsky.social?tab=media')
  })
  it('他のオリジンへ出るもの・不正な値は既定の画面にする', () => {
    for (const v of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '', undefined, 3, ['/home']]) {
      expect(safeRedirectPath(v)).toBe('/home')
    }
  })
})

describe('アカウントのログイン状態', () => {
  const session = { did: 'did:plc:a', handle: 'a.test', accessJwt: 'x', refreshJwt: 'y', active: true } as AtpSessionData

  it('アプリパスワードと OAuth のどちらでもログイン中と判定する', () => {
    expect(isSignedIn({ session })).toBe(true)
    expect(isSignedIn({ oauth: true })).toBe(true)
    expect(isSignedIn({ oauth: false })).toBe(false)
    expect(isSignedIn(null)).toBe(false)
  })

  it('アプリパスワードでログインし直すと OAuth の印は外れ、ログアウトで両方消える', () => {
    setActivePinia(createPinia())
    const accounts = useAccountsStore()
    accounts.upsertAccount({ did: 'did:plc:a', handle: 'a.test', service: 'https://pds.test', oauth: true })
    accounts.setActive('did:plc:a')
    expect(accounts.isLoggedIn).toBe(true)
    accounts.setSession('did:plc:a', session)
    expect(accounts.active?.oauth).toBe(false)
    accounts.clearSession('did:plc:a')
    expect(accounts.isLoggedIn).toBe(false)
  })
})

describe('isUnknownOAuthState (#137)', () => {
  it('処理済み・この端末で始めていない応答のエラーだけを当てる (アプリの再起動で同じ戻りが届いても失敗と表示しない)', () => {
    expect(isUnknownOAuthState(new Error('Unknown authorization session "abc"'))).toBe(true)
    expect(isUnknownOAuthState(new Error('Issuer mismatch'))).toBe(false)
    expect(isUnknownOAuthState(new Error('access_denied'))).toBe(false)
    expect(isUnknownOAuthState('Unknown authorization session')).toBe(false)
  })
})
