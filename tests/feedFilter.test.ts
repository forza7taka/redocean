import { describe, expect, it } from 'vitest'
import { actorOf, feedFilterPredicate, hasLink, hasMedia, quietActors, quietLimit, QUIET_MIN_POSTS } from '@/lib/feedFilter'
import type { FeedViewPost } from '@/types'

let n = 0
function item(author: string, opts: { embed?: unknown; facets?: unknown; repostBy?: string; uri?: string } = {}): FeedViewPost {
  const uri = opts.uri ?? `at://${author}/app.bsky.feed.post/${n++}`
  return {
    post: {
      uri,
      cid: 'c',
      author: { did: author, handle: `${author}.test` },
      record: { $type: 'app.bsky.feed.post', text: 't', createdAt: '', ...(opts.facets ? { facets: opts.facets } : {}) },
      indexedAt: '2026-01-01T00:00:00Z',
      ...(opts.embed ? { embed: opts.embed } : {}),
    },
    ...(opts.repostBy
      ? {
          reason: {
            $type: 'app.bsky.feed.defs#reasonRepost',
            by: { did: opts.repostBy, handle: 'r.test' },
            indexedAt: '2026-01-01T00:00:00Z',
          },
        }
      : {}),
  } as unknown as FeedViewPost
}

const IMAGES = { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://cdn.example/t.jpg', fullsize: '', alt: '' }] }
const EXTERNAL = { $type: 'app.bsky.embed.external#view', external: { uri: 'https://example.com', title: '', description: '' } }
const LINK_FACET = [
  { index: { byteStart: 0, byteEnd: 1 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://example.com' }] },
]
const MENTION_FACET = [{ index: { byteStart: 0, byteEnd: 1 }, features: [{ $type: 'app.bsky.richtext.facet#mention', did: 'did:x' }] }]

describe('画像だけ・リンクだけ (#172)', () => {
  it('画像・動画を含む投稿を見分ける (引用に添付したものも含む)', () => {
    expect(hasMedia(item('a', { embed: IMAGES }).post)).toBe(true)
    expect(hasMedia(item('a', { embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: IMAGES, record: {} } }).post)).toBe(true)
    expect(hasMedia(item('a', { embed: { $type: 'app.bsky.embed.video#view', cid: 'v', playlist: '' } }).post)).toBe(true)
    expect(hasMedia(item('a', { embed: EXTERNAL }).post)).toBe(false)
    expect(hasMedia(item('a').post)).toBe(false)
  })

  it('リンクカード・本文中のリンクを見分ける (メンションはリンクではない)', () => {
    expect(hasLink(item('a', { embed: EXTERNAL }).post)).toBe(true)
    expect(hasLink(item('a', { embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: EXTERNAL, record: {} } }).post)).toBe(true)
    expect(hasLink(item('a', { facets: LINK_FACET }).post)).toBe(true)
    expect(hasLink(item('a', { facets: MENTION_FACET }).post)).toBe(false)
    expect(hasLink(item('a', { embed: IMAGES }).post)).toBe(false)
    // 壊れた facets でも落ちない
    expect(hasLink(item('a', { facets: [{ features: null }, {}] }).post)).toBe(false)
  })
})

describe('たまに投稿する人 (#172)', () => {
  it('リポストはリポストした人の分として数える', () => {
    expect(actorOf(item('a', { repostBy: 'r' }))).toBe('r')
    expect(actorOf(item('a'))).toBe('a')
  })

  it('基準は読み込んだ件数に応じて上がる (少ないうちは 2 件まで)', () => {
    expect(quietLimit(0)).toBe(QUIET_MIN_POSTS)
    expect(quietLimit(30)).toBe(2)
    expect(quietLimit(150)).toBe(3)
    expect(quietLimit(500)).toBe(10)
  })

  it('読み込んだ範囲で投稿の少ない人だけを残す', () => {
    const items = [...Array.from({ length: 5 }, () => item('busy')), item('rare'), item('rare'), item('x', { repostBy: 'rare2' })]
    const quiet = quietActors(items)
    expect([...quiet].sort()).toEqual(['rare', 'rare2'])
    const keep = feedFilterPredicate('quiet', items)
    expect(items.filter(keep).map(actorOf)).toEqual(['rare', 'rare', 'rare2'])
  })

  it('同じ投稿の重複は数えない', () => {
    const same = item('a', { uri: 'at://a/app.bsky.feed.post/same' })
    expect(quietActors([same, same, same, item('a')]).has('a')).toBe(true)
  })

  it('空の一覧でも落ちない', () => {
    expect(quietActors([]).size).toBe(0)
    expect([].filter(feedFilterPredicate('quiet', []))).toEqual([])
  })
})

describe('絞り込みの判定関数', () => {
  it('すべて・画像・リンクを切り替える', () => {
    const items = [item('a', { embed: IMAGES }), item('b', { embed: EXTERNAL }), item('c')]
    expect(items.filter(feedFilterPredicate('all', items))).toHaveLength(3)
    expect(items.filter(feedFilterPredicate('media', items)).map((i) => i.post.author.did)).toEqual(['a'])
    expect(items.filter(feedFilterPredicate('links', items)).map((i) => i.post.author.did)).toEqual(['b'])
  })
})
