import { describe, expect, it } from 'vitest'
import { hasImageWithoutAlt, hasMedia } from '@/lib/post'

const images = (alts: string[]) => ({ $type: 'app.bsky.embed.images#view', images: alts.map((alt) => ({ alt })) })

describe('hasImageWithoutAlt', () => {
  it('ALT が空の画像があれば true', () => {
    expect(hasImageWithoutAlt({ embed: images(['猫', '']) })).toBe(true)
    expect(hasImageWithoutAlt({ embed: images(['  ']) })).toBe(true)
  })
  it('すべて ALT があれば false', () => {
    expect(hasImageWithoutAlt({ embed: images(['猫', '犬']) })).toBe(false)
  })
  it('引用に添付した画像も見る', () => {
    expect(hasImageWithoutAlt({ embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: images(['']) } as never })).toBe(true)
  })
  it('画像がなければ false', () => {
    expect(hasImageWithoutAlt({})).toBe(false)
    expect(hasImageWithoutAlt({ embed: { $type: 'app.bsky.embed.external#view' } })).toBe(false)
  })
})

describe('hasMedia', () => {
  it('画像・動画・引用に添付したメディアを判定する', () => {
    expect(hasMedia({ embed: images(['a']) })).toBe(true)
    expect(hasMedia({ embed: { $type: 'app.bsky.embed.video#view' } })).toBe(true)
    expect(
      hasMedia({ embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: { $type: 'app.bsky.embed.video#view' } } as never }),
    ).toBe(true)
    expect(hasMedia({ embed: { $type: 'app.bsky.embed.record#view' } })).toBe(false)
    expect(hasMedia({})).toBe(false)
  })
})
