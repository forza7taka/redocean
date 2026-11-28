// app.bsky.embed.images の画像 blob 上限 (lexicon: maxSize 1,000,000 bytes)
export const MAX_IMAGE_BYTES = 1_000_000
export const MAX_IMAGES = 4

export interface PreparedImage {
  blob: Blob
  aspectRatio: { width: number; height: number }
}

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

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

/**
 * 画像を上限サイズ以下に縮小・再圧縮し、アスペクト比とともに返す。
 * (EXIF 位置情報などのメタデータも再エンコードにより除去される)
 */
export async function prepareImage(file: Blob, maxBytes = MAX_IMAGE_BYTES): Promise<PreparedImage> {
  const img = await loadImage(file)
  let scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight))
  let quality = 0.9
  for (let i = 0; i < 8; i++) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not supported')
    // JPEG は透過できないため、透過 PNG の透明部分が黒くならないよう白で塗ってから描画する
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await toBlob(canvas, quality)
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
