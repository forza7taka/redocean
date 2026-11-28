import { describe, expect, it } from 'vitest'
import { mediaThumb } from '@/lib/mediaGrid'

const images = (n: number) => ({
  $type: 'app.bsky.embed.images#view',
  images: Array.from({ length: n }, (_, i) => ({ thumb: `https://cdn.example/${i}.jpg`, fullsize: '', alt: i === 0 ? '猫' : '' })),
})

describe('メディアのグリッド', () => {
  it('最初の画像のサムネイルと枚数を返す', () => {
    expect(mediaThumb({ embed: images(3) })).toEqual({ thumb: 'https://cdn.example/0.jpg', alt: '猫', count: 3, video: false })
  })

  it('動画と、引用に添付したメディアも対象にする', () => {
    expect(mediaThumb({ embed: { $type: 'app.bsky.embed.video#view', thumbnail: 'https://v.example/t.jpg', alt: 'a' } })).toEqual({
      thumb: 'https://v.example/t.jpg',
      alt: 'a',
      count: 1,
      video: true,
    })
    expect(mediaThumb({ embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: images(1) } })?.count).toBe(1)
  })

  it('メディアのない投稿・http(s) 以外の URL は null', () => {
    expect(mediaThumb({ embed: { $type: 'app.bsky.embed.external#view' } })).toBeNull()
    expect(mediaThumb({})).toBeNull()
    expect(mediaThumb({ embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'javascript:alert(1)' }] } })).toBeNull()
    // サムネイルのない動画は枠だけ
    expect(mediaThumb({ embed: { $type: 'app.bsky.embed.video#view', thumbnail: 'data:x' } })?.thumb).toBe('')
  })
})
