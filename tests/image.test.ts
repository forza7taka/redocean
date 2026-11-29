import { describe, expect, it } from 'vitest'
import { BlobRef, lexicons } from '@atproto/api'
import { CID } from 'multiformats/cid'
import {
  canSendOriginal,
  encodeCandidates,
  hasTransparency,
  imageEmbedOf,
  MAX_GALLERY_IMAGES,
  MAX_IMAGE_BYTES,
  stripJpegMetadata,
  stripPngMetadata,
} from '@/lib/image'

const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload]
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

/** Exif (big endian) に Orientation (0x0112) を 1 つだけ入れた APP1 */
function exif(orientation: number) {
  const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]
  return seg(0xe1, [...ascii('Exif'), 0, 0, ...tiff])
}

function jpeg(orientation: number) {
  return new Uint8Array([
    0xff,
    0xd8,
    ...seg(0xe0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...exif(orientation),
    ...seg(0xe2, ascii('ICC_PROFILE')),
    ...seg(0xed, ascii('Photoshop 3.0')),
    ...seg(0xfe, ascii('comment')),
    ...seg(0xdb, [0, 1, 2, 3]),
    0xff,
    0xda,
    0,
    4,
    9,
    9,
    0xff,
    0xd9,
  ])
}

function chunk(type: string, data: number[]) {
  const len = data.length
  return [len >>> 24, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff, ...ascii(type), ...data, 1, 2, 3, 4]
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

describe('画像をそのまま送るかの判定', () => {
  it('lexicon の上限 (maxSize) 以下に合わせている', () => {
    const def = lexicons.getDef('app.bsky.embed.images#image') as unknown as { properties: { image: { maxSize: number } } }
    expect(MAX_IMAGE_BYTES).toBeLessThanOrEqual(def.properties.image.maxSize)
  })
  it('上限以下の JPEG / PNG はそのまま送る', () => {
    expect(canSendOriginal({ type: 'image/jpeg', size: 900_000 })).toBe(true)
    expect(canSendOriginal({ type: 'image/png', size: MAX_IMAGE_BYTES })).toBe(true)
  })
  it('上限を超えるもの・その他の形式は再圧縮する', () => {
    expect(canSendOriginal({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toBe(false)
    expect(canSendOriginal({ type: 'image/heic', size: 100 })).toBe(false)
    expect(canSendOriginal({ type: 'image/webp', size: 100 })).toBe(false)
    expect(canSendOriginal({ type: 'image/jpeg', size: 0 })).toBe(false)
  })
  it('透過のある画像は透過を保てる形式を先に試す', () => {
    expect(encodeCandidates(true)[0]).toBe('image/png')
    expect(encodeCandidates(true)).toContain('image/webp')
    expect(encodeCandidates(false)).toEqual(['image/jpeg'])
  })
  it('透明な画素を見つける', () => {
    expect(hasTransparency(new Uint8ClampedArray([0, 0, 0, 255, 1, 1, 1, 255]))).toBe(false)
    expect(hasTransparency(new Uint8ClampedArray([0, 0, 0, 255, 1, 1, 1, 128]))).toBe(true)
  })
})

describe('stripJpegMetadata', () => {
  it('Exif・IPTC・コメントを取り除き、色の情報と画素データは残す', () => {
    const src = jpeg(1)
    const out = stripJpegMetadata(src)!
    expect(out.orientation).toBe(1)
    const text = String.fromCharCode(...out.bytes)
    expect(text).not.toContain('Exif')
    expect(text).not.toContain('Photoshop')
    expect(text).not.toContain('comment')
    expect(text).toContain('JFIF')
    expect(text).toContain('ICC_PROFILE')
    expect([...out.bytes.slice(-6)]).toEqual([0, 4, 9, 9, 0xff, 0xd9])
    expect(out.bytes.length).toBeLessThan(src.length)
  })
  it('向きの指定 (Orientation) を読む', () => {
    expect(stripJpegMetadata(jpeg(6))!.orientation).toBe(6)
  })
  it('JPEG でなければ null', () => {
    expect(stripJpegMetadata(new Uint8Array(PNG_SIG))).toBe(null)
    expect(stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x40]))).toBe(null)
  })
})

describe('stripPngMetadata', () => {
  it('テキスト・eXIf・日時のチャンクだけを取り除く', () => {
    const src = new Uint8Array([
      ...PNG_SIG,
      ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]),
      ...chunk('tEXt', ascii('Comment\0secret')),
      ...chunk('eXIf', [1, 2, 3]),
      ...chunk('tRNS', [0]),
      ...chunk('IDAT', [7, 7, 7]),
      ...chunk('IEND', []),
    ])
    const out = stripPngMetadata(src)!
    const text = String.fromCharCode(...out.bytes)
    expect(text).not.toContain('secret')
    expect(text).not.toContain('eXIf')
    for (const t of ['IHDR', 'tRNS', 'IDAT', 'IEND']) expect(text).toContain(t)
    expect(out.orientation).toBe(1)
  })
  it('PNG でなければ null', () => {
    expect(stripPngMetadata(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toBe(null)
  })
})

describe('imageEmbedOf (#95)', () => {
  const blob = new BlobRef(CID.parse('bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'), 'image/jpeg', 1000)
  const uploaded = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ image: blob, alt: `画像 ${i + 1}`, aspectRatio: { width: 4, height: 3 } }))
  const post = (embed: unknown) => ({ $type: 'app.bsky.feed.post', text: '', createdAt: new Date().toISOString(), embed })

  it('4 枚までは従来の images、5 枚以上は gallery にする', () => {
    expect(imageEmbedOf(uploaded(4)).$type).toBe('app.bsky.embed.images')
    const g = imageEmbedOf(uploaded(5))
    expect(g.$type).toBe('app.bsky.embed.gallery')
    expect(g.$type === 'app.bsky.embed.gallery' && g.items.length).toBe(5)
  })

  it('作れる投稿レコードは lexicon に合う (1・4・5・10 枚)', () => {
    for (const n of [1, 4, 5, MAX_GALLERY_IMAGES]) {
      expect(() => lexicons.assertValidRecord('app.bsky.feed.post', post(imageEmbedOf(uploaded(n))))).not.toThrow()
    }
  })

  it('引用に付けたギャラリーも lexicon に合う', () => {
    const quoted = { uri: 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3n2ozugncr22j', cid: blob.ref.toString() }
    const embed = {
      $type: 'app.bsky.embed.recordWithMedia',
      record: { $type: 'app.bsky.embed.record', record: quoted },
      media: imageEmbedOf(uploaded(5)),
    }
    expect(() => lexicons.assertValidRecord('app.bsky.feed.post', post(embed))).not.toThrow()
  })

  it('作成画面の上限 (10 枚) は lexicon の上限 (20) 以下で、超えると作らない', () => {
    const def = lexicons.getDef('app.bsky.embed.gallery') as unknown as { properties: { items: { maxLength: number } } }
    expect(MAX_GALLERY_IMAGES).toBeLessThanOrEqual(def.properties.items.maxLength)
    expect(() => imageEmbedOf(uploaded(MAX_GALLERY_IMAGES + 1))).toThrow()
  })
})
