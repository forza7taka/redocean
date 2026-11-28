import { describe, expect, it } from 'vitest'
import { safeHttpUrl, rkeyOf, bskyAppUrl } from '@/lib/uri'
import { extractLegacySettings, purgeLegacyStorage } from '@/lib/legacyMigration'

function memoryStorage(init: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(init))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    keys: () => [...data.keys()],
  }
}

describe('safeHttpUrl', () => {
  it('http(s) のみ許可する', () => {
    expect(safeHttpUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
    expect(safeHttpUrl('http://example.com')).toBe('http://example.com/')
  })
  it('javascript: / data: などは拒否する', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl(' JAVASCRIPT:alert(1)')).toBeNull()
    expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(safeHttpUrl('not a url')).toBeNull()
  })
})

describe('at-uri', () => {
  it('レコードキーを長さに関係なく取り出す', () => {
    expect(rkeyOf('at://did:plc:abc/app.bsky.feed.post/3kabcdefghi2a')).toBe('3kabcdefghi2a')
    expect(rkeyOf('at://did:plc:abc/app.bsky.feed.generator/whats-hot')).toBe('whats-hot')
  })
  it('bsky.app の URL を組み立てる', () => {
    expect(bskyAppUrl('at://did:plc:abc/app.bsky.feed.post/3kx', 'alice.test')).toBe('https://bsky.app/profile/alice.test/post/3kx')
  })
})

describe('旧データの移行', () => {
  const legacy = {
    translationApiKey: 'key',
    translationLang: 'en',
    handed: false,
    users: [
      {
        did: 'did:plc:aaa',
        handle: 'a.test',
        server: 'https://pds.example',
        password: 'abcd-efgh-ijkl-mnop',
        color: '#3460FB',
        langs: ['ja', '', 'en'],
        push: { enable: true, enableLiked: false },
      },
      { did: null, handle: 'broken' },
    ],
  }

  it('パスワードを引き継がない', () => {
    const extracted = extractLegacySettings(legacy)!
    expect(JSON.stringify(extracted)).not.toContain('abcd-efgh-ijkl-mnop')
    expect(extracted.accounts).toEqual([{ did: 'did:plc:aaa', handle: 'a.test', service: 'https://pds.example', avatar: undefined }])
    expect(extracted.accountPrefs['did:plc:aaa'].postLangs).toEqual(['ja', 'en'])
    expect(extracted.accountPrefs['did:plc:aaa'].push.like).toBe(false)
    expect(extracted.app.handed).toBe('left')
  })

  it('平文パスワードを含む旧キーを削除する', () => {
    const local = memoryStorage({
      redocean: JSON.stringify(legacy),
      passwords: JSON.stringify([{ did: 'did:plc:aaa', password: 'abcd-efgh-ijkl-mnop' }]),
      logins: '[]',
      'redocean-settings': '{}',
    })
    const session = memoryStorage({ vuex: '{"accessJwt":"x"}' })
    const extracted = purgeLegacyStorage(local, session)!
    expect(extracted.accounts).toHaveLength(1)
    expect(local.keys()).toEqual(['redocean-settings'])
    expect(session.keys()).toEqual([])
  })

  it('不正なデータでも例外にならない', () => {
    expect(extractLegacySettings(null)).toBeNull()
    expect(extractLegacySettings({ users: 'x' })?.accounts).toEqual([])
    expect(purgeLegacyStorage(memoryStorage({ redocean: '{broken' }), memoryStorage())).toBeNull()
  })
})
