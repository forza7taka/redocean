/**
 * 画像の埋め込み情報から、ALT (代替テキスト) の初期値になる説明文を読む (#108)。
 * 送るときにはメタデータを取り除く (#49) ため、取り除く前の元のファイルから読む。
 * - JPEG: Exif の ImageDescription、XMP の dc:description (なければ dc:title)
 * - PNG: tEXt / iTXt (圧縮なし) の Description (なければ Title)、iTXt の XMP、eXIf の ImageDescription
 */

/** ALT の入力欄の上限 (文字) */
export const MAX_ALT_LENGTH = 2000

/** XMP・PNG のテキストとして読む文字列の上限 (これより長いものは読まない。DoS 対策) */
export const MAX_TEXT_LENGTH = 256 * 1024

const utf8 = new TextDecoder('utf-8')
const latin1 = new TextDecoder('latin1')

/** カメラが自動で入れる、内容を表さない文字列 */
const PLACEHOLDER =
  /^(?:[a-z0-9 _.-]*(?:digital (?:still )?camera|dsc)[a-z0-9 _.-]*|default|untitled|image|picture|photo|created with (?:gimp|the gimp)|screenshot)$/i

/** 説明文として使える形に整える。使えなければ null */
export function cleanDescription(value: string | null | undefined): string | null {
  if (!value) return null
  // 制御文字 (改行・タブは残す) と NUL を除く
  // eslint-disable-next-line no-control-regex
  const s = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()
  // 決まり文句は短いので、長い文字列には正規表現を当てない
  if (!s || (s.length <= 200 && PLACEHOLDER.test(s))) return null
  return s.length > MAX_ALT_LENGTH ? s.slice(0, MAX_ALT_LENGTH) : s
}

function startsWith(bytes: Uint8Array, text: string, offset = 0): boolean {
  if (offset + text.length > bytes.length) return false
  for (let i = 0; i < text.length; i++) if (bytes[offset + i] !== text.charCodeAt(i)) return false
  return true
}

/** TIFF (Exif) の IFD0 の ImageDescription (0x010E) */
export function tiffDescription(tiff: Uint8Array): string | null {
  if (tiff.length < 8) return null
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)
  const order = view.getUint16(0)
  if (order !== 0x4949 && order !== 0x4d4d) return null
  const little = order === 0x4949
  const ifd = view.getUint32(4, little)
  if (ifd + 2 > tiff.length) return null
  const count = view.getUint16(ifd, little)
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12
    if (entry + 12 > tiff.length) break
    if (view.getUint16(entry, little) !== 0x010e || view.getUint16(entry + 2, little) !== 2) continue
    const n = view.getUint32(entry + 4, little)
    if (n > MAX_TEXT_LENGTH) return null
    const offset = n <= 4 ? entry + 8 : view.getUint32(entry + 8, little)
    if (offset + n > tiff.length) return null
    // 規格は ASCII だが、実際には UTF-8 で書くソフトが多い
    return cleanDescription(utf8.decode(tiff.subarray(offset, offset + n)))
  }
  return null
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => safeCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function safeCodePoint(n: number): string {
  return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
}

const isNameChar = (c: string | undefined) => c !== undefined && /[\w.:-]/.test(c)

/**
 * `<tag ...>中身</tag>` を先頭から順に探す (正規表現を使わず、indexOf で線形時間に処理する)。
 * 開きタグの直後が名前の続きの文字 (`<dc:titles` など) のものは飛ばす。
 */
function* elements(xml: string, tag: string): Generator<{ attrs: string; inner: string }> {
  const open = `<${tag}`
  const close = `</${tag}>`
  let pos = 0
  while (pos < xml.length) {
    const start = xml.indexOf(open, pos)
    if (start < 0) return
    const after = start + open.length
    if (isNameChar(xml[after])) {
      pos = after
      continue
    }
    const gt = xml.indexOf('>', after)
    if (gt < 0) return
    const attrs = xml.slice(after, gt)
    if (attrs.endsWith('/')) {
      yield { attrs: attrs.slice(0, -1), inner: '' }
      pos = gt + 1
      continue
    }
    const end = xml.indexOf(close, gt + 1)
    // 閉じタグがなければ、後ろの開きタグにも閉じタグはない
    if (end < 0) return
    yield { attrs, inner: xml.slice(gt + 1, end) }
    pos = end + close.length
  }
}

/** タグを取り除く (線形時間) */
function stripTags(s: string): string {
  let out = ''
  let pos = 0
  while (pos < s.length) {
    const lt = s.indexOf('<', pos)
    if (lt < 0) return out + s.slice(pos)
    out += s.slice(pos, lt)
    const gt = s.indexOf('>', lt + 1)
    if (gt < 0) return out
    pos = gt + 1
  }
  return out
}

/** 属性の形 (dc:<name>="…") の値 */
function attributeValue(xml: string, name: string): string | null {
  const key = `${name}=`
  let pos = 0
  while (pos < xml.length) {
    const at = xml.indexOf(key, pos)
    if (at < 0) return null
    pos = at + key.length
    if (isNameChar(xml[at - 1])) continue
    const quote = xml[pos]
    if (quote !== '"' && quote !== "'") continue
    const end = xml.indexOf(quote, pos + 1)
    if (end < 0) return null
    return xml.slice(pos + 1, end)
  }
  return null
}

/** XMP の dc:<name> (rdf:Alt の x-default を優先、属性の形にも対応) */
function xmpValue(xml: string, name: 'description' | 'title'): string | null {
  for (const element of elements(xml, `dc:${name}`)) {
    const items = [...elements(element.inner, 'rdf:li')]
    const preferred = items.find((m) => /xml:lang=["']x-default["']/.test(m.attrs)) ?? items[0]
    const raw = preferred ? preferred.inner : element.inner
    return cleanDescription(decodeEntities(stripTags(raw)))
  }
  const attr = attributeValue(xml, `dc:${name}`)
  return attr === null ? null : cleanDescription(decodeEntities(attr))
}

export function xmpDescription(xml: string): { description: string | null; title: string | null } {
  if (xml.length > MAX_TEXT_LENGTH) return { description: null, title: null }
  return { description: xmpValue(xml, 'description'), title: xmpValue(xml, 'title') }
}

const XMP_HEADER = 'http://ns.adobe.com/xap/1.0/\0'

function fromJpeg(bytes: Uint8Array): string | null {
  let exif: string | null = null
  let xmp: { description: string | null; title: string | null } | null = null
  let pos = 2
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) break
    const marker = bytes[pos + 1]
    // SOS (画像データの開始) より後にメタデータはない
    if (marker === 0xda || marker === 0xd9) break
    const len = (bytes[pos + 2] << 8) | bytes[pos + 3]
    if (len < 2 || pos + 2 + len > bytes.length) break
    const payload = bytes.subarray(pos + 4, pos + 2 + len)
    if (marker === 0xe1) {
      if (startsWith(payload, 'Exif\0\0')) exif ??= tiffDescription(payload.subarray(6))
      else if (startsWith(payload, XMP_HEADER)) xmp ??= xmpDescription(utf8.decode(payload.subarray(XMP_HEADER.length)))
    }
    pos += 2 + len
  }
  return xmp?.description ?? exif ?? xmp?.title ?? null
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

interface PngChunk {
  type: string
  data: Uint8Array
}

/** 先頭から順にチャンクを読む (途中で切れたら、そこまで) */
function* pngChunks(bytes: Uint8Array): Generator<PngChunk> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let pos = 8
  while (pos + 12 <= bytes.length) {
    const len = view.getUint32(pos)
    const end = pos + 12 + len
    if (end > bytes.length) return
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8))
    yield { type, data: bytes.subarray(pos + 8, pos + 8 + len) }
    if (type === 'IEND') return
    pos = end
  }
}

let crcTable: Uint32Array | null = null
function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let c = ~0
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return ~c >>> 0
}

const TEXT_TYPES = ['tEXt', 'iTXt', 'eXIf']

/**
 * ファイルの末尾の一部から、説明のチャンク (tEXt / iTXt / eXIf) を探す。
 * PNG では画素データ (IDAT) の後ろに置くソフトもあるため。チャンクの境目が分からないので種類の名前で探し、CRC で確かめる。
 */
export function* pngTailChunks(bytes: Uint8Array): Generator<PngChunk> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // CRC を計算する量の上限 (偽の候補を大量に並べたファイルでも時間がかからないように)
  let budget = 4 * bytes.length
  for (let i = 4; i + 8 <= bytes.length; i++) {
    // 't' / 'i' / 'e' で始まる位置だけを調べる
    const c = bytes[i]
    if (c !== 0x74 && c !== 0x69 && c !== 0x65) continue
    const type = TEXT_TYPES.find((t) => startsWith(bytes, t, i))
    if (!type) continue
    const len = view.getUint32(i - 4)
    if (len > MAX_TEXT_LENGTH || i + 4 + len + 4 > bytes.length) continue
    budget -= len + 4
    if (budget < 0) return
    if (crc32(bytes.subarray(i, i + 4 + len)) !== view.getUint32(i + 4 + len)) continue
    yield { type, data: bytes.subarray(i + 4, i + 4 + len) }
    i += 4 + len + 3
  }
}

function describePng(chunks: Iterable<PngChunk>): string | null {
  const text: Record<string, string> = {}
  let exif: string | null = null
  let xmp: { description: string | null; title: string | null } | null = null
  for (const { type, data } of chunks) {
    if ((type === 'tEXt' || type === 'iTXt') && data.length <= MAX_TEXT_LENGTH) {
      const nul = data.indexOf(0)
      if (nul > 0) {
        const keyword = latin1.decode(data.subarray(0, nul))
        let value: string | null = null
        if (type === 'tEXt') {
          value = latin1.decode(data.subarray(nul + 1))
        } else if (data[nul + 1] === 0) {
          // iTXt: 圧縮フラグ・圧縮方式・言語タグ\0・訳したキーワード\0・本文 (UTF-8)。圧縮したものは読まない
          const lang = data.indexOf(0, nul + 3)
          const translated = lang < 0 ? -1 : data.indexOf(0, lang + 1)
          if (translated >= 0) value = utf8.decode(data.subarray(translated + 1))
        }
        if (value !== null) {
          if (keyword === 'XML:com.adobe.xmp') xmp ??= xmpDescription(value)
          else text[keyword] ??= value
        }
      }
    } else if (type === 'eXIf') {
      exif ??= tiffDescription(data)
    }
  }
  return cleanDescription(text.Description) ?? xmp?.description ?? exif ?? cleanDescription(text.Title) ?? xmp?.title ?? null
}

const isPng = (bytes: Uint8Array) => bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)

/** JPEG / PNG の埋め込み情報から説明文を読む。なければ null */
export function readImageDescription(bytes: Uint8Array): string | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) return fromJpeg(bytes)
  if (isPng(bytes)) return describePng(pngChunks(bytes))
  return null
}

/** 読む対象のファイルの大きさの上限 (これより大きいものは読まない) */
const MAX_READ_BYTES = 50_000_000
/** 読むのはファイルの先頭のこの大きさまで (JPEG のメタデータは画素データより前にある) */
export const HEAD_BYTES = 2 * 1024 * 1024
/** PNG で先頭に見つからなかったときに調べる末尾の大きさ */
export const PNG_TAIL_BYTES = 512 * 1024

/** 選んだファイル (JPEG / PNG) から説明文を読む。読めなければ null */
export async function descriptionFromFile(file: Blob): Promise<string | null> {
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > MAX_READ_BYTES) return null
  try {
    const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer())
    const found = readImageDescription(head)
    if (found || file.size <= HEAD_BYTES || !isPng(head)) return found
    const tail = new Uint8Array(await file.slice(Math.max(HEAD_BYTES, file.size - PNG_TAIL_BYTES)).arrayBuffer())
    return describePng(pngTailChunks(tail))
  } catch {
    return null
  }
}
