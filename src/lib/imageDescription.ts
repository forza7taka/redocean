/**
 * 画像の埋め込み情報から、ALT (代替テキスト) の初期値になる説明文を読む (#108)。
 * 送るときにはメタデータを取り除く (#49) ため、取り除く前の元のファイルから読む。
 * - JPEG: Exif の ImageDescription、XMP の dc:description (なければ dc:title)
 * - PNG: tEXt / iTXt (圧縮なし) の Description (なければ Title)、iTXt の XMP、eXIf の ImageDescription
 */

/** ALT の入力欄の上限 (文字) */
export const MAX_ALT_LENGTH = 2000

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
  if (!s || PLACEHOLDER.test(s)) return null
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

/** XMP の dc:<name> (rdf:Alt の x-default を優先、属性の形にも対応) */
function xmpValue(xml: string, name: 'description' | 'title'): string | null {
  const element = new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)</dc:${name}>`).exec(xml)
  if (element) {
    const items = [...element[1].matchAll(/<rdf:li\b([^>]*)>([\s\S]*?)<\/rdf:li>/g)]
    const preferred = items.find((m) => /xml:lang=["']x-default["']/.test(m[1])) ?? items[0]
    const raw = preferred ? preferred[2] : element[1]
    return cleanDescription(decodeEntities(raw.replace(/<[^>]*>/g, '')))
  }
  const attr = new RegExp(`\\bdc:${name}=(?:"([^"]*)"|'([^']*)')`).exec(xml)
  return attr ? cleanDescription(decodeEntities(attr[1] ?? attr[2] ?? '')) : null
}

export function xmpDescription(xml: string): { description: string | null; title: string | null } {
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

function fromPng(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const text: Record<string, string> = {}
  let exif: string | null = null
  let xmp: { description: string | null; title: string | null } | null = null
  let pos = 8
  while (pos + 12 <= bytes.length) {
    const len = view.getUint32(pos)
    const end = pos + 12 + len
    if (end > bytes.length) break
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8))
    const data = bytes.subarray(pos + 8, pos + 8 + len)
    if (type === 'tEXt' || type === 'iTXt') {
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
    pos = end
    if (type === 'IEND') break
  }
  return cleanDescription(text.Description) ?? xmp?.description ?? exif ?? cleanDescription(text.Title) ?? xmp?.title ?? null
}

/** JPEG / PNG の埋め込み情報から説明文を読む。なければ null */
export function readImageDescription(bytes: Uint8Array): string | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) return fromJpeg(bytes)
  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return fromPng(bytes)
  return null
}

/** 読む対象のファイルの大きさの上限 (これより大きいものは読まない) */
const MAX_READ_BYTES = 50_000_000

/** 選んだファイル (JPEG / PNG) から説明文を読む。読めなければ null */
export async function descriptionFromFile(file: Blob): Promise<string | null> {
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > MAX_READ_BYTES) return null
  try {
    return readImageDescription(new Uint8Array(await file.arrayBuffer()))
  } catch {
    return null
  }
}
