import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  addMutedDomain,
  hostMatches,
  isDomainMuted,
  linkHostsOf,
  MAX_MUTED_DOMAINS,
  mutedDomainsOf,
  normalizeDomain,
  removeMutedDomain,
} from '@/lib/domainMute'
import { buildSyncedSettings } from '@/lib/settingsSync'

const ME = 'did:plc:me'
const link = (uri: string) => ({ index: { byteStart: 0, byteEnd: 1 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri }] })
const external = (uri: string) => ({ $type: 'app.bsky.embed.external#view', external: { uri, title: '', description: '' } })

describe('ドメインのミュート (#193)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('入力をドメイン名にそろえる', () => {
    expect(normalizeDomain('example.com')).toBe('example.com')
    expect(normalizeDomain(' https://WWW.Example.com/path?q=1 ')).toBe('example.com')
    expect(normalizeDomain('news.example.co.jp')).toBe('news.example.co.jp')
    expect(normalizeDomain('日本語.jp')).toBe('xn--wgv71a119e.jp')
    expect(normalizeDomain('example.com:8080')).toBe('example.com')
    expect(normalizeDomain('example.co.jp')).toBe('example.co.jp')
    expect(normalizeDomain('co.uk.example')).toBe('co.uk.example')
  })

  it('ドメインとして使えない入力は受け付けない', () => {
    for (const bad of [
      '',
      '   ',
      'localhost',
      '192.168.0.1',
      'javascript:alert(1)',
      'a..b',
      'not a domain',
      '[::1]',
      'mailto:a@mail.com',
      'co.jp',
      'com.au',
      '-dash.com',
      'dash-.com',
      `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.com`,
    ]) {
      expect(normalizeDomain(bad), bad).toBeNull()
    }
  })

  it('サブドメインも対象にし、似た名前は対象にしない', () => {
    expect(hostMatches('example.com', ['example.com'])).toBe(true)
    expect(hostMatches('www.example.com', ['example.com'])).toBe(true)
    expect(hostMatches('news.example.com', ['example.com'])).toBe(true)
    expect(hostMatches('badexample.com', ['example.com'])).toBe(false)
    expect(hostMatches('example.com.evil.test', ['example.com'])).toBe(false)
  })

  it('本文のリンク・リンクカード・引用に添付したリンクカードを見る', () => {
    expect(linkHostsOf({ record: { facets: [link('https://a.example/x')] } })).toEqual(['a.example'])
    expect(linkHostsOf({ embed: external('https://b.example/') })).toEqual(['b.example'])
    expect(linkHostsOf({ embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: external('https://c.example/') } })).toEqual([
      'c.example',
    ])
    // http(s) 以外は見ない
    expect(linkHostsOf({ record: { facets: [link('mailto:x@d.example')] } })).toEqual([])
    expect(isDomainMuted({ embed: external('https://news.example.com/a') }, ['example.com'])).toBe(true)
    expect(isDomainMuted({ embed: external('https://other.test/') }, ['example.com'])).toBe(false)
    expect(isDomainMuted({ embed: external('https://example.com/') }, [])).toBe(false)
    // 形の崩れたレコードでも例外にしない
    expect(linkHostsOf({ record: { facets: { not: 'array' } } })).toEqual([])
    expect(linkHostsOf({ record: { facets: [{ features: 'x' }] } })).toEqual([])
  })

  it('アカウントごとに端末へ保存し、重複・上限・不正な入力を断る', () => {
    expect(addMutedDomain(ME, 'https://example.com/')).toBe('added')
    expect(addMutedDomain(ME, 'www.example.com')).toBe('duplicate')
    expect(addMutedDomain(ME, 'nope')).toBe('invalid')
    expect(mutedDomainsOf(ME)).toEqual(['example.com'])
    expect(mutedDomainsOf('did:plc:other')).toEqual([])
    for (let i = 0; mutedDomainsOf(ME).length < MAX_MUTED_DOMAINS; i++) addMutedDomain(ME, `d${i}.test`)
    expect(addMutedDomain(ME, 'one-more.test')).toBe('full')
    removeMutedDomain(ME, 'example.com')
    expect(mutedDomainsOf(ME)).not.toContain('example.com')
  })

  it('公開の設定の同期には含めない (誰をどうしたかに当たる個人的なデータのため)', () => {
    addMutedDomain(ME, 'example.com')
    expect(JSON.stringify(buildSyncedSettings(ME))).not.toContain('example.com')
  })
})
