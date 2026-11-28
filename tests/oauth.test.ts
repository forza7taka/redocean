import { describe, expect, it } from 'vitest'
import published from '../public/client-metadata.json'
import { CLIENT_METADATA, OAUTH_SCOPE, PRODUCTION_ORIGIN, oauthAvailable } from '@/lib/oauth-env'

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

  it('本番と開発 (ループバック) でのみ使える', () => {
    expect(oauthAvailable({ origin: PRODUCTION_ORIGIN, hostname: 'redocean.forza7.org' })).toBe(true)
    expect(oauthAvailable({ origin: 'http://127.0.0.1:5173', hostname: '127.0.0.1' })).toBe(true)
    expect(oauthAvailable({ origin: 'http://localhost:5173', hostname: 'localhost' })).toBe(true)
    expect(oauthAvailable({ origin: 'https://example.com', hostname: 'example.com' })).toBe(false)
  })
})
