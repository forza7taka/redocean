import { describe, expect, it } from 'vitest'
import { buildSearchQuery, EMPTY_SEARCH_FIELDS, normalizeActor, parseSearchQuery, searchFieldErrors } from '@/lib/searchQuery'

describe('searchQuery', () => {
  it('入力から検索語を組み立てる', () => {
    const q = buildSearchQuery({
      ...EMPTY_SEARCH_FIELDS,
      words: ' cat  dog ',
      phrase: 'hello "world"',
      exclude: 'spam -ads',
      tags: '#art ＃photo',
      from: '@Alice.bsky.social',
      mentions: 'did:plc:abc123',
      lang: 'ja',
      domain: 'Example.com',
      since: '2026-01-01',
      until: '2026-02-01',
    })
    expect(q).toBe(
      'cat dog "hello world" -spam -ads #art #photo from:alice.bsky.social mentions:did:plc:abc123 lang:ja domain:example.com since:2026-01-01 until:2026-02-01',
    )
  })

  it('正しくない項目は含めず、誤りとして返す', () => {
    const f = { ...EMPTY_SEARCH_FIELDS, words: 'x', from: 'not a handle', lang: '日本語', domain: 'nodot', since: '2026-02-30' }
    expect(buildSearchQuery(f)).toBe('x')
    expect(searchFieldErrors(f).sort()).toEqual(['domain', 'from', 'lang', 'since'])
  })

  it('from: には me を使える', () => {
    expect(normalizeActor('me', true)).toBe('me')
    expect(normalizeActor('me')).toBe(null)
    expect(buildSearchQuery({ ...EMPTY_SEARCH_FIELDS, from: 'ME' })).toBe('from:me')
  })

  it('検索語を項目に分ける', () => {
    const f = parseSearchQuery(
      'cat "exact words" -spam #art from:alice.bsky.social to:bob.test lang:en since:2026-01-01 until:2026-01-31 domain:a.com',
    )
    expect(f).toEqual({
      words: 'cat',
      phrase: 'exact words',
      exclude: 'spam',
      tags: 'art',
      from: 'alice.bsky.social',
      mentions: 'bob.test',
      lang: 'en',
      domain: 'a.com',
      since: '2026-01-01',
      until: '2026-01-31',
    })
    // 組み立て直すと同じ条件になる
    expect(parseSearchQuery(buildSearchQuery(f))).toEqual(f)
  })
})
