import type { $Typed, AppBskyEmbedGallery, AppBskyEmbedImages, BlobRef } from '@atproto/api'

/**
 * 画像の blob 上限。
 * lexicon (app.bsky.embed.images#image) の maxSize は 2,000,000 bytes に引き上げられたが、
 * 古い lexicon のままの PDS (自前のサーバなど) は 1,000,000 bytes を超える blob を含む投稿を拒否するため、
 * 互換性のある 1,000,000 bytes に合わせる。
 */
export const MAX_IMAGE_BYTES = 1_000_000
export const MAX_IMAGES = 4
/** ギャラリー (app.bsky.embed.gallery) の作成画面の上限。lexicon の上限は 20 だが、作成画面では 10 にするよう定められている (#95) */
export const MAX_GALLERY_IMAGES = 10
/** 縮小するときの長辺の上限 (px) */
const MAX_DIMENSION = 2000

export interface PreparedImage {
  blob: Blob
  aspectRatio: { width: number; height: number }
}

export interface PrepareImageOptions {
  maxBytes?: number
  /** 上限以下の JPEG / PNG は再圧縮せずに送る (位置情報などのメタデータは取り除く) */
  keepOriginal?: boolean
}

// ---- 判定 (純粋関数・テスト対象) ----

/** そのまま送ってよい形式 (メタデータを可逆に取り除ける形式) */
const ORIGINAL_TYPES = ['image/jpeg', 'image/png']

/**
 * 元のファイルを (メタデータだけ取り除いて) そのまま送れるか。
 * 上限を超えるもの・JPEG / PNG 以外 (HEIC・WebP・GIF など) は再圧縮する。
 */
export function canSendOriginal(file: { type: string; size: number }, maxBytes = MAX_IMAGE_BYTES): boolean {
  return ORIGINAL_TYPES.includes(file.type) && file.size > 0 && file.size <= maxBytes
}

/** 再圧縮するときに試す形式の順番。透過のある画像は透過を保てる形式を先に試す */
export function encodeCandidates(hasAlpha: boolean): string[] {
  return hasAlpha ? ['image/png', 'image/webp', 'image/jpeg'] : ['image/jpeg']
}

/** JPEG の APP1 (Exif) から向き (Orientation) を読む。なければ 1 */
function exifOrientation(seg: Uint8Array): number {
  // seg: "Exif\0\0" + TIFF
  if (seg.length < 14 || String.fromCharCode(...seg.subarray(0, 4)) !== 'Exif') return 1
  const tiff = seg.subarray(6)
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)
  const little = view.getUint16(0) === 0x4949
  const ifd = view.getUint32(4, little)
  if (ifd + 2 > tiff.length) return 1
  const count = view.getUint16(ifd, little)
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12
    if (entry + 12 > tiff.length) break
    if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little)
  }
  return 1
}

export interface StrippedImage {
  bytes: Uint8Array
  /** JPEG の Exif の向き。1 以外は画素を回転させる必要があるため、そのままは送れない */
  orientation: number
}

/**
 * JPEG から位置情報などのメタデータ (APP1 の Exif / XMP、APP13 の IPTC、コメント) を可逆に取り除く。
 * 画素データ・色の情報 (APP0 JFIF・APP2 ICC・APP14 Adobe) は残す。JPEG として読めなければ null。
 */
export function stripJpegMetadata(bytes: Uint8Array): StrippedImage | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  const parts: Uint8Array[] = [bytes.subarray(0, 2)]
  let orientation = 1
  let pos = 2
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) return null
    const marker = bytes[pos + 1]
    // SOS (画像データの開始) 以降はそのまま残す
    if (marker === 0xda) {
      parts.push(bytes.subarray(pos))
      break
    }
    const len = (bytes[pos + 2] << 8) | bytes[pos + 3]
    if (len < 2 || pos + 2 + len > bytes.length) return null
    const segment = bytes.subarray(pos, pos + 2 + len)
    if (marker === 0xe1) {
      orientation = Math.max(orientation, exifOrientation(segment.subarray(4)))
    } else if (marker !== 0xed && marker !== 0xfe) {
      parts.push(segment)
    }
    pos += 2 + len
  }
  if (parts.length < 2) return null
  return { bytes: concat(parts), orientation }
}

/** PNG のメタデータ用チャンク (位置情報を含みうる eXIf・テキスト・日時) */
const PNG_METADATA_CHUNKS = ['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** PNG からメタデータ用のチャンクを可逆に取り除く (画素・透過・色の情報は残す)。PNG として読めなければ null */
export function stripPngMetadata(bytes: Uint8Array): StrippedImage | null {
  if (bytes.length < 8 || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const parts: Uint8Array[] = [bytes.subarray(0, 8)]
  let pos = 8
  while (pos + 12 <= bytes.length) {
    const len = view.getUint32(pos)
    const end = pos + 12 + len
    if (end > bytes.length) return null
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8))
    if (!PNG_METADATA_CHUNKS.includes(type)) parts.push(bytes.subarray(pos, end))
    pos = end
    if (type === 'IEND') break
  }
  return { bytes: concat(parts), orientation: 1 }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

/** RGBA の画素に透明・半透明な点があるか */
export function hasTransparency(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true
  }
  return false
}

// ---- ブラウザでの処理 ----

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/** 元のファイルからメタデータだけを取り除いたもの。そのまま送れなければ null */
async function stripOriginal(file: Blob, maxBytes: number): Promise<Blob | null> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const stripped = file.type === 'image/png' ? stripPngMetadata(bytes) : stripJpegMetadata(bytes)
  if (!stripped || stripped.orientation !== 1 || stripped.bytes.length > maxBytes) return null
  return new Blob([stripped.bytes as Uint8Array<ArrayBuffer>], { type: file.type })
}

function sourceMayHaveAlpha(type: string) {
  return type !== 'image/jpeg'
}

/**
 * 投稿する画像を用意し、アスペクト比とともに返す。
 * - keepOriginal: 上限以下の JPEG / PNG はメタデータだけ取り除いてそのまま送る (画質と PNG の透過を保つ)
 * - それ以外は上限以下になるまで縮小・再圧縮する。透過のある画像は PNG / WebP を先に試し、
 *   どうしても収まらないときだけ JPEG (透明部分は白) にする。
 * 再エンコードでも EXIF の位置情報などのメタデータは除去される。
 */
export async function prepareImage(file: Blob, options: PrepareImageOptions = {}): Promise<PreparedImage> {
  const maxBytes = options.maxBytes ?? MAX_IMAGE_BYTES
  const img = await loadImage(file)
  const original = { width: img.naturalWidth, height: img.naturalHeight }
  if (options.keepOriginal && canSendOriginal(file, maxBytes)) {
    const blob = await stripOriginal(file, maxBytes)
    if (blob) return { blob, aspectRatio: original }
  }

  let scale = Math.min(1, MAX_DIMENSION / Math.max(original.width, original.height))
  const draw = (s: number, background: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(original.width * s))
    canvas.height = Math.max(1, Math.round(original.height * s))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not supported')
    if (background) {
      // JPEG は透過できないため、透明部分が黒くならないよう白で塗ってから描画する
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return { canvas, ctx }
  }

  let alpha = false
  if (options.keepOriginal && sourceMayHaveAlpha(file.type)) {
    const { canvas, ctx } = draw(scale, false)
    alpha = hasTransparency(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
  }

  // 透過を保てる形式 (PNG・WebP) を、縮小しながら試す
  if (alpha) {
    for (const type of encodeCandidates(true).filter((t) => t !== 'image/jpeg')) {
      let s = scale
      for (let i = 0; i < 6; i++) {
        const { canvas } = draw(s, false)
        const blob = await toBlob(canvas, type, 0.9)
        // ブラウザが対応していない形式は PNG で返るため、種類も確かめる
        if (blob && blob.type === type && blob.size <= maxBytes) {
          return { blob, aspectRatio: { width: canvas.width, height: canvas.height } }
        }
        if (blob && blob.type !== type) break
        s *= 0.8
      }
    }
  }

  let quality = 0.9
  for (let i = 0; i < 8; i++) {
    const { canvas } = draw(scale, true)
    const blob = await toBlob(canvas, 'image/jpeg', quality)
    if (blob && blob.size <= maxBytes) {
      return { blob, aspectRatio: { width: canvas.width, height: canvas.height } }
    }
    if (quality > 0.6) {
      quality -= 0.1
    } else {
      scale *= 0.8
    }
  }
  throw new Error('Image is too large')
}

// ---- 投稿の画像の埋め込み (#95) ----

export interface UploadedImage {
  image: BlobRef
  alt: string
  aspectRatio: { width: number; height: number }
}

/**
 * 画像の埋め込みを作る。4 枚までは従来の app.bsky.embed.images (対応していないクライアントでも表示できる)、
 * 5 枚以上は app.bsky.embed.gallery (各画像に aspectRatio が必須) にする。
 */
export function imageEmbedOf(images: UploadedImage[]): $Typed<AppBskyEmbedImages.Main> | $Typed<AppBskyEmbedGallery.Main> {
  if (images.length > MAX_GALLERY_IMAGES) throw new Error(`too many images: ${images.length}`)
  if (images.length <= MAX_IMAGES) return { $type: 'app.bsky.embed.images', images }
  return {
    $type: 'app.bsky.embed.gallery',
    items: images.map((i) => ({ $type: 'app.bsky.embed.gallery#image' as const, image: i.image, alt: i.alt, aspectRatio: i.aspectRatio })),
  }
}
