import { describe, expect, it } from 'vitest'
import published from '../public/client-metadata.json'
import { CLIENT_METADATA, OAUTH_SCOPE, PRODUCTION_ORIGIN, oauthAvailable, safeRedirectPath } from '@/lib/oauth-env'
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

  it('Android アプリ版 (WebView のオリジンは https://localhost) では使わない (アプリパスワードでログインする。#137)', () => {
    expect(oauthAvailable({ origin: 'https://localhost', hostname: 'localhost' })).toBe(false)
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
