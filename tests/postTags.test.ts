import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import { addTag, MAX_TAG_BYTES, MAX_TAG_GRAPHEMES, MAX_TAGS, normalizeTag, postTags, tagProblem } from '@/lib/postTags'

const def = () =>
  lexicons.getDef('app.bsky.feed.post') as unknown as {
    record: { properties: { tags: { maxLength: number; items: { maxLength: number; maxGraphemes: number } } } }
  }

const post = (tags: unknown) => ({ $type: 'app.bsky.feed.post', text: 'hi', createdAt: new Date().toISOString(), tags })

describe('投稿タグ (#96)', () => {
  it('上限は lexicon と同じ', () => {
    const tags = def().record.properties.tags
    expect(MAX_TAGS).toBe(tags.maxLength)
    expect(MAX_TAG_GRAPHEMES).toBe(tags.items.maxGraphemes)
    expect(MAX_TAG_BYTES).toBe(tags.items.maxLength)
  })

  it('先頭の # と前後の空白を取る', () => {
    expect(normalizeTag('  #redocean ')).toBe('redocean')
    expect(normalizeTag('＃日本語')).toBe('日本語')
  })

  it('足せないものは理由を返す', () => {
    expect(addTag([], ' # ')).toEqual({ tags: [], problem: 'empty' })
    expect(addTag([], 'a b').problem).toBe('space')
    expect(addTag(['Tag'], 'tag').problem).toBe('duplicate')
    expect(addTag(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 'i').problem).toBe('full')
    expect(tagProblem('あ'.repeat(65), [])).toBe('tooLong')
    expect(tagProblem('あ'.repeat(64), [])).toBeNull()
    // 書記素は 64 以内でも 640 バイトを超えるもの (結合文字の多い絵文字)
    expect(tagProblem('👨‍👩‍👧‍👦'.repeat(30), [])).toBe('tooLong')
  })

  it('足したタグの投稿レコードは lexicon の検証を通る', () => {
    let tags: string[] = []
    for (const t of ['#bluesky', '日本語', 'あ'.repeat(64), 'a', 'b', 'c', 'd', 'e']) tags = addTag(tags, t).tags
    expect(tags).toHaveLength(MAX_TAGS)
    expect(() => lexicons.assertValidRecord('app.bsky.feed.post', post(tags))).not.toThrow()
    // 上限を超えるものは lexicon でも拒否される (足せないようにしている理由)
    expect(() => lexicons.assertValidRecord('app.bsky.feed.post', post([...tags, 'x']))).toThrow()
    expect(() => lexicons.assertValidRecord('app.bsky.feed.post', post(['あ'.repeat(65)]))).toThrow()
  })

  it('表示するタグは不正な値を除き、重複なし・最大 8 個', () => {
    expect(postTags(post(['a', 'A', 3, '', 'b c', '#d']))).toEqual(['a', 'd'])
    expect(postTags(post(Array.from({ length: 12 }, (_, i) => `t${i}`)))).toHaveLength(MAX_TAGS)
    expect(postTags({ text: '' })).toEqual([])
    expect(postTags(null)).toEqual([])
  })
})
