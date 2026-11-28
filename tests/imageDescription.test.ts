import { describe, expect, it } from 'vitest'
import {
  cleanDescription,
  descriptionFromFile,
  HEAD_BYTES,
  MAX_ALT_LENGTH,
  MAX_TEXT_LENGTH,
  readImageDescription,
  tiffDescription,
  xmpDescription,
} from '@/lib/imageDescription'
import { stripJpegMetadata, stripPngMetadata } from '@/lib/image'

const enc = new TextEncoder()
const bytesOf = (s: string) => [...enc.encode(s)]
const latin = (s: string) => [...s].map((c) => c.charCodeAt(0))

/** JPEG のセグメント (マーカー + 長さ + 中身) */
const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload]

/** IFD0 に ImageDescription (0x010E, ASCII) だけを持つ TIFF */
function tiff(description: string, little = true): number[] {
  const text = [...bytesOf(description), 0]
  const u16 = (n: number) => (little ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff])
  const u32 = (n: number) =>
    little ? [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24] : [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
  const header = [...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8)]
  // IFD: 件数 1 + エントリ 12 バイト + 次の IFD 4 バイト = 18。値は 8 + 18 = 26 から
  const inline = text.length <= 4
  const value = inline ? [...text, 0, 0, 0, 0].slice(0, 4) : u32(26)
  const ifd = [...u16(1), ...u16(0x010e), ...u16(2), ...u32(text.length), ...value, ...u32(0)]
  return [...header, ...ifd, ...(inline ? [] : text)]
}

function xmp(inner: string) {
  return `<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description>${inner}</rdf:Description></rdf:RDF></x:xmpmeta>`
}

function jpeg(...segments: number[][]): Uint8Array {
  // SOI + APP0 (JFIF) + メタデータ + SOS + 画素データ + EOI
  return new Uint8Array([0xff, 0xd8, ...seg(0xe0, latin('JFIF\0')), ...segments.flat(), ...seg(0xda, [1, 2, 3]), 9, 9, 0xff, 0xd9])
}

function crc32(data: number[]) {
  let c = ~0
  for (const b of data) {
    c ^= b
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  }
  return ~c >>> 0
}
function chunk(type: string, data: number[]) {
  const body = [...latin(type), ...data]
  const be = (n: number) => [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
  return [...be(data.length), ...body, ...be(crc32(body))]
}
function png(...chunks: number[][]): Uint8Array {
  const ihdr = chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...ihdr,
    ...chunks.flat(),
    ...chunk('IDAT', [1, 2]),
    ...chunk('IEND', []),
  ])
}

describe('画像の埋め込み情報から ALT の候補 (#108)', () => {
  it('JPEG の Exif ImageDescription を読む (UTF-8・リトルエンディアン / ビッグエンディアン)', () => {
    expect(readImageDescription(jpeg(seg(0xe1, [...latin('Exif\0\0'), ...tiff('夕焼けの海と灯台')])))).toBe('夕焼けの海と灯台')
    expect(readImageDescription(jpeg(seg(0xe1, [...latin('Exif\0\0'), ...tiff('A cat on a sofa', false)])))).toBe('A cat on a sofa')
    // 4 バイト以下の値はエントリの中に入る
    expect(tiffDescription(new Uint8Array(tiff('Sky')))).toBe('Sky')
  })

  it('JPEG の XMP dc:description を Exif より優先する (x-default の言語)', () => {
    const x = xmp(
      '<dc:description><rdf:Alt><rdf:li xml:lang="en">English</rdf:li><rdf:li xml:lang="x-default">犬 &amp; 猫 &#x1F431;</rdf:li></rdf:Alt></dc:description>',
    )
    const file = jpeg(
      seg(0xe1, [...latin('Exif\0\0'), ...tiff('Exif の説明')]),
      seg(0xe1, [...latin('http://ns.adobe.com/xap/1.0/\0'), ...bytesOf(x)]),
    )
    expect(readImageDescription(file)).toBe('犬 & 猫 🐱')
  })

  it('XMP の属性の形と、説明がないときの dc:title', () => {
    expect(xmpDescription(xmp('<rdf:Description dc:description="Mountain view"/>')).description).toBe('Mountain view')
    const titleOnly = jpeg(
      seg(0xe1, [
        ...latin('http://ns.adobe.com/xap/1.0/\0'),
        ...bytesOf(xmp('<dc:title><rdf:Alt><rdf:li>題名</rdf:li></rdf:Alt></dc:title>')),
      ]),
    )
    expect(readImageDescription(titleOnly)).toBe('題名')
  })

  it('PNG の tEXt Description を Title より優先する', () => {
    expect(readImageDescription(png(chunk('tEXt', latin('Title\0Old title')), chunk('tEXt', latin('Description\0Café photo'))))).toBe(
      'Café photo',
    )
    expect(readImageDescription(png(chunk('tEXt', latin('Title\0Only title'))))).toBe('Only title')
  })

  it('PNG の iTXt (UTF-8・圧縮なし) と XMP、eXIf を読む', () => {
    const itxt = (keyword: string, text: string) => chunk('iTXt', [...latin(keyword), 0, 0, 0, ...latin('ja'), 0, 0, ...bytesOf(text)])
    expect(readImageDescription(png(itxt('Description', '桜の木')))).toBe('桜の木')
    expect(
      readImageDescription(
        png(itxt('XML:com.adobe.xmp', xmp('<dc:description><rdf:Alt><rdf:li>XMP の説明</rdf:li></rdf:Alt></dc:description>'))),
      ),
    ).toBe('XMP の説明')
    expect(readImageDescription(png(chunk('eXIf', tiff('From eXIf'))))).toBe('From eXIf')
    // 圧縮した iTXt は読まない
    expect(readImageDescription(png(chunk('iTXt', [...latin('Description'), 0, 1, 0, 0, 0, 0x78, 0x9c])))).toBeNull()
  })

  it('説明がない・カメラが自動で入れる文字列・JPEG / PNG 以外は null', () => {
    expect(readImageDescription(jpeg())).toBeNull()
    expect(readImageDescription(png())).toBeNull()
    expect(readImageDescription(jpeg(seg(0xe1, [...latin('Exif\0\0'), ...tiff('OLYMPUS DIGITAL CAMERA')])))).toBeNull()
    expect(readImageDescription(jpeg(seg(0xe1, [...latin('Exif\0\0'), ...tiff('   ')])))).toBeNull()
    expect(readImageDescription(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull()
  })

  it('壊れたファイルでも例外にしない', () => {
    const broken = jpeg(seg(0xe1, [...latin('Exif\0\0'), 0x49, 0x49, 42, 0, 0xff, 0xff, 0, 0]))
    expect(readImageDescription(broken)).toBeNull()
    expect(readImageDescription(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]))).toBeNull()
  })

  it('制御文字を除き、長すぎるものは切り詰める', () => {
    expect(cleanDescription('a\u0000b\u0007\nc ')).toBe('ab\nc')
    expect(cleanDescription('x'.repeat(MAX_ALT_LENGTH + 10))?.length).toBe(MAX_ALT_LENGTH)
    expect(cleanDescription('SONY DSC')).toBeNull()
  })

  it('送るときのメタデータの除去で説明文は消える (読むのは除去する前)', () => {
    const j = jpeg(seg(0xe1, [...latin('Exif\0\0'), ...tiff('秘密の場所')]))
    expect(readImageDescription(stripJpegMetadata(j)!.bytes)).toBeNull()
    const p = png(chunk('tEXt', latin('Description\0Secret')))
    expect(readImageDescription(stripPngMetadata(p)!.bytes)).toBeNull()
  })
})

describe('埋め込み情報の解析の DoS 対策 (#108 セキュリティレビュー)', () => {
  const elapsed = (fn: () => unknown) => {
    const t = performance.now()
    fn()
    return performance.now() - t
  }

  it('閉じていない dc:description を大量に並べても、すぐに終わり null を返す', () => {
    const evil = '<dc:description'.repeat(200_000)
    // 上限を超える長さは読まない
    let result: ReturnType<typeof xmpDescription> | null = null
    expect(elapsed(() => (result = xmpDescription(evil)))).toBeLessThan(200)
    expect(result).toEqual({ description: null, title: null })
    // 上限ちょうどまでの長さでも線形時間で処理する
    const justUnder = '<dc:description>'.repeat(Math.floor(MAX_TEXT_LENGTH / 16))
    expect(elapsed(() => (result = xmpDescription(justUnder)))).toBeLessThan(200)
    expect(result).toEqual({ description: null, title: null })
    const attrs = 'dc:description="'.repeat(Math.floor(MAX_TEXT_LENGTH / 16))
    expect(elapsed(() => (result = xmpDescription(attrs)))).toBeLessThan(200)
    const lis = `<dc:description>${'<rdf:li>'.repeat(30_000)}</dc:description>`
    expect(elapsed(() => (result = xmpDescription(lis)))).toBeLessThan(200)
    const tags = `<dc:description>${'<'.repeat(200_000)}</dc:description>`
    expect(elapsed(() => (result = xmpDescription(tags)))).toBeLessThan(200)
    expect(result).toEqual({ description: null, title: null })
  })

  it('PNG の長すぎるテキストのチャンクは読まない', () => {
    const big = png(chunk('tEXt', latin('Description\0' + 'a'.repeat(MAX_TEXT_LENGTH + 1))))
    expect(readImageDescription(big)).toBeNull()
    const evil = png(chunk('iTXt', [...latin('XML:com.adobe.xmp'), 0, 0, 0, 0, 0, ...latin('<dc:description'.repeat(16_000))]))
    expect(elapsed(() => readImageDescription(evil))).toBeLessThan(200)
  })

  it('XMP の閉じタグのない要素・自己終了タグ・似た名前のタグを正しく扱う', () => {
    expect(xmpDescription(xmp('<dc:descriptions>違う</dc:descriptions><dc:description>正しい</dc:description>')).description).toBe('正しい')
    expect(xmpDescription(xmp('<dc:description/><dc:title>題名</dc:title>'))).toEqual({ description: null, title: '題名' })
    expect(xmpDescription('<dc:description>閉じていない').description).toBeNull()
    expect(xmpDescription("<x dc:description='属性の値'/>").description).toBe('属性の値')
  })

  it('ファイルは先頭だけを読む。PNG で画素データの後ろにある説明は末尾から探す', async () => {
    const pad = (n: number) => chunk('IDAT', new Array(n).fill(7))
    const ihdr = chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    // 先頭にあるもの
    const head = new Uint8Array([...sig, ...ihdr, ...chunk('tEXt', latin('Description\0At the head')), ...pad(10), ...chunk('IEND', [])])
    expect(await descriptionFromFile(new Blob([head], { type: 'image/png' }))).toBe('At the head')
    // 先頭の読む範囲 (HEAD_BYTES) を超えた後ろにあるもの
    const filler = new Uint8Array(HEAD_BYTES + 1000).fill(7)
    const tail = new Blob(
      [
        new Uint8Array([...sig, ...ihdr]),
        new Uint8Array(chunk('IDAT', []).slice(0, 8)),
        filler,
        new Uint8Array([...chunk('tEXt', latin('Description\0At the tail')), ...chunk('IEND', [])]),
      ],
      { type: 'image/png' },
    )
    expect(await descriptionFromFile(tail)).toBe('At the tail')
    // JPEG
    const j = jpeg(seg(0xe1, [...latin('Exif\0\0'), ...tiff('JPEG の説明')]))
    expect(await descriptionFromFile(new Blob([new Uint8Array(j), filler], { type: 'image/jpeg' }))).toBe('JPEG の説明')
    expect(await descriptionFromFile(new Blob([new Uint8Array(j)], { type: 'image/gif' }))).toBeNull()
  })

  it('末尾の探索は、偽の候補を大量に並べても時間がかからない', async () => {
    const be = (n: number) => [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
    const fake = [...be(200_000), ...latin('tEXt')]
    const many = new Uint8Array(512 * 1024)
    for (let i = 0; i + fake.length <= many.length; i += fake.length) many.set(fake, i)
    const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const file = new Blob([sig, new Uint8Array(HEAD_BYTES), many], { type: 'image/png' })
    const t = performance.now()
    expect(await descriptionFromFile(file)).toBeNull()
    expect(performance.now() - t).toBeLessThan(1000)
  })
})
