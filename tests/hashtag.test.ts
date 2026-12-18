import { describe, expect, it } from 'vitest'
import { RichText } from '@atproto/api'
import { COMPOSE_TAG_STATE, composeTagText, menuTagOf, normalizeTag, TAG_MAX_GRAPHEMES, tagText } from '@/lib/hashtag'

describe('hashtag (#249)', () => {
  it('タグの値をそのまま返し、先頭の # / ＃ は外す', () => {
    expect(normalizeTag('bluesky')).toBe('bluesky')
    expect(normalizeTag('#ブルスコ')).toBe('ブルスコ')
    expect(normalizeTag('＃日本語')).toBe('日本語')
    expect(normalizeTag(['tag1', 'tag2'])).toBe('tag1')
    expect(tagText('bluesky')).toBe('#bluesky')
  })

  it('空・空白・制御文字・ゼロ幅・文字の向きを変える文字を含むタグは受け付けない', () => {
    expect(normalizeTag('')).toBe(null)
    expect(normalizeTag('#')).toBe(null)
    expect(normalizeTag(undefined)).toBe(null)
    expect(normalizeTag('a b')).toBe(null)
    expect(normalizeTag('a\u3000b')).toBe(null)
    expect(normalizeTag('a\nb')).toBe(null)
    expect(normalizeTag('a\u0000b')).toBe(null)
    expect(normalizeTag('a\u200bb')).toBe(null)
    expect(normalizeTag('a\u202eb')).toBe(null)
    expect(normalizeTag('abc\u061cdef')).toBe(null)
    expect(normalizeTag('a\ufeffb')).toBe(null)
    expect(normalizeTag('\ufe0f')).toBe(null)
  })

  it('末尾が記号のタグは扱わない (公式 SDK が末尾の記号を外し、別のタグになるため)', () => {
    expect(normalizeTag('foo.')).toBe(null)
    expect(normalizeTag('日本!')).toBe(null)
    expect(normalizeTag('foo.bar')).toBe('foo.bar')
  })

  it('見えている文字と facet のタグが同じときだけメニューに使う', () => {
    expect(menuTagOf('#cats', 'cats')).toBe('cats')
    expect(menuTagOf('＃猫', '猫')).toBe('猫')
    expect(menuTagOf('#cute', 'scam')).toBe(null)
    expect(menuTagOf('cats', 'cats')).toBe(null)
    expect(menuTagOf('#a b', 'a b')).toBe(null)
  })

  it('数字と記号だけのものはタグにならない (公式 SDK と同じ)', () => {
    expect(normalizeTag('123')).toBe(null)
    expect(normalizeTag('!!')).toBe(null)
    expect(normalizeTag('2026年')).toBe('2026年')
  })

  it('上限 (64 書記素・640 バイト) を超えるタグは受け付けない', () => {
    expect(normalizeTag('a'.repeat(TAG_MAX_GRAPHEMES))).toBe('a'.repeat(TAG_MAX_GRAPHEMES))
    expect(normalizeTag('a'.repeat(TAG_MAX_GRAPHEMES + 1))).toBe(null)
    // 絵文字は 1 書記素で数える
    expect(normalizeTag('🦋'.repeat(TAG_MAX_GRAPHEMES))).toBe('🦋'.repeat(TAG_MAX_GRAPHEMES))
    expect(normalizeTag('🦋'.repeat(TAG_MAX_GRAPHEMES + 1))).toBe(null)
    // 640 バイトを超えるもの (結合文字を重ねると、書記素は 64 以下でもバイトが多い: 21 バイト × 40)
    expect(normalizeTag(('a' + '\u0301'.repeat(10)).repeat(40))).toBe(null)
  })

  it('履歴の state から本文を作る。入れた本文は公式 SDK で同じタグとして認識される', () => {
    expect(composeTagText({ [COMPOSE_TAG_STATE]: 'bluesky' })).toBe('#bluesky ')
    expect(composeTagText({ [COMPOSE_TAG_STATE]: 'a b' })).toBe('')
    expect(composeTagText({ [COMPOSE_TAG_STATE]: ['x'] })).toBe('')
    expect(composeTagText({})).toBe('')
    expect(composeTagText(null)).toBe('')
    for (const tag of ['ブルスコ', 'bluesky', 'foo.bar', '2026年', '🦋']) {
      const rt = new RichText({ text: composeTagText({ [COMPOSE_TAG_STATE]: tag }) })
      rt.detectFacetsWithoutResolution()
      expect(rt.facets?.[0]?.features[0]).toMatchObject({ $type: 'app.bsky.richtext.facet#tag', tag })
    }
  })
})
