import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import { externalDetails, formatPublishedDate, MAX_AUTHORS } from '@/lib/externalDetails'

const base = { uri: 'https://example.com/a', title: 'T', description: 'D' }

describe('記事リンクカードの詳細 (#113)', () => {
  it('lexicon (viewExternal) の値から、公開日・読了時間・配信元・書き手を取り出す', () => {
    const view = {
      ...base,
      createdAt: '2026-01-02T03:04:05.000Z',
      readingTime: 7,
      source: { uri: 'at://did:plc:pub/site.standard.publication/1', title: 'Example Blog', icon: 'https://cdn.example/icon.png' },
      associatedProfiles: [{ did: 'did:plc:alice', handle: 'alice.test', displayName: 'Alice', avatar: 'https://cdn.example/a.jpg' }],
    }
    // テスト用データが lexicon の形に合っていることを確かめる
    expect(lexicons.validate('app.bsky.embed.external#viewExternal', view).success).toBe(true)
    expect(externalDetails(view)).toEqual({
      source: 'Example Blog',
      sourceIcon: 'https://cdn.example/icon.png',
      publishedAt: '2026-01-02T03:04:05.000Z',
      readingTime: 7,
      authors: [{ did: 'did:plc:alice', name: 'Alice', handle: 'alice.test', avatar: 'https://cdn.example/a.jpg' }],
      moreAuthors: 0,
    })
  })

  it('何もなければ null (従来のカードのまま)', () => {
    expect(externalDetails(base)).toBeNull()
    expect(externalDetails(null)).toBeNull()
  })

  it('不正な値は表示しない', () => {
    const d = externalDetails({
      ...base,
      createdAt: 'not a date',
      readingTime: -3,
      source: { title: '  ', icon: 'javascript:alert(1)' },
      associatedProfiles: [{ did: 'bad', displayName: 'X' }, null, { did: 'did:plc:b', handle: 'b.test' }],
    })
    expect(d).toEqual({
      source: null,
      sourceIcon: null,
      publishedAt: null,
      readingTime: null,
      authors: [expect.objectContaining({ name: 'b.test' })],
      moreAuthors: 0,
    })
    expect(externalDetails({ ...base, readingTime: 1.5 })).toBeNull()
    expect(externalDetails({ ...base, source: { title: 'S', icon: 'javascript:alert(1)' } })?.sourceIcon).toBeNull()
  })

  it('書き手は重複を除き、上限を超えた分は人数だけ数える', () => {
    const profiles = ['a', 'b', 'a', 'c', 'd', 'e'].map((x) => ({ did: `did:plc:${x}`, handle: `${x}.test` }))
    const d = externalDetails({ ...base, associatedProfiles: profiles })
    expect(d?.authors.map((a) => a.handle)).toEqual(['a.test', 'b.test', 'c.test'].slice(0, MAX_AUTHORS))
    expect(d?.moreAuthors).toBe(2)
  })

  it('ブロックしている・されている書き手は出さず、ミュート・ラベルで隠す人はアバターを出さない', () => {
    const av = (x: string) => `https://cdn.example/${x}.jpg`
    const profiles = [
      { did: 'did:plc:blocking', handle: 'blocking.test', avatar: av('1'), viewer: { blocking: 'at://did:plc:me/app.bsky.graph.block/1' } },
      { did: 'did:plc:blockedby', handle: 'blockedby.test', avatar: av('2'), viewer: { blockedBy: true } },
      { did: 'did:plc:muted', handle: 'muted.test', avatar: av('3'), viewer: { muted: true } },
      { did: 'did:plc:labeled', handle: 'labeled.test', avatar: av('4'), labels: [{ val: 'porn' }] },
      { did: 'did:plc:ok', handle: 'ok.test', avatar: av('5'), viewer: { muted: false, blockedBy: false } },
    ]
    const hidden: string[] = []
    const d = externalDetails(
      { ...base, associatedProfiles: profiles },
      {
        hideAvatar: (p) => {
          const labels = (p as { labels?: { val: string }[] }).labels ?? []
          if (labels.length) hidden.push((p as { did: string }).did)
          return labels.length > 0
        },
      },
    )
    expect(d?.authors.map((a) => [a.handle, a.avatar])).toEqual([
      ['muted.test', null],
      ['labeled.test', null],
      ['ok.test', av('5')],
    ])
    expect(d?.moreAuthors).toBe(0)
    expect(hidden).toEqual(['did:plc:labeled'])
    // 全員ブロック関係なら書き手の欄自体を出さない
    expect(externalDetails({ ...base, associatedProfiles: profiles.slice(0, 2) })).toBeNull()
  })

  it('長い名前は切り詰める', () => {
    const d = externalDetails({ ...base, source: { title: 'x'.repeat(300) } })
    expect(d?.source?.length).toBe(101)
  })

  it('公開日を年月日で表示する', () => {
    expect(formatPublishedDate('2026-01-02T03:04:05.000Z', 'en-US')).toMatch(/2026/)
    expect(formatPublishedDate('bad', 'en-US')).toBe('')
  })
})
