// 投稿画面のメディアの確認 (モック PDS): 画像を再圧縮しない・PNG の透過を保つ (#49)
// 使い方: node e2e/compose-media.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { lexicons, jsonToLex } = require('@atproto/api')
const { BASE, login } = require('./helpers.cjs')
const { posted } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

/** ブラウザの canvas で画像を作る (透過あり・なし、ノイズで大きくする) */
async function makeImage(page, { width, height, type, alpha, noise }) {
  const bytes = await page.evaluate(
    async ({ width, height, type, alpha, noise }) => {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const ctx = c.getContext('2d')
      const img = ctx.createImageData(width, height)
      for (let i = 0; i < img.data.length; i += 4) {
        const v = noise ? Math.floor(Math.random() * 256) : 200
        img.data[i] = v
        img.data[i + 1] = noise ? Math.floor(Math.random() * 256) : 40
        img.data[i + 2] = 40
        img.data[i + 3] = alpha && (i / 4) % width < width / 2 ? 0 : 255
      }
      ctx.putImageData(img, 0, 0)
      const blob = await new Promise((r) => c.toBlob(r, type, 0.95))
      return [...new Uint8Array(await blob.arrayBuffer())]
    },
    { width, height, type, alpha, noise },
  )
  return Buffer.from(bytes)
}

/** PNG の IEND の前に tEXt チャンク (メタデータ) を差し込む */
function withPngText(buf, text) {
  const data = Buffer.from(`Comment\0${text}`)
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const chunk = Buffer.concat([len, Buffer.from('tEXt'), data, Buffer.alloc(4)])
  const iend = buf.length - 12
  return Buffer.concat([buf.subarray(0, iend), chunk, buf.subarray(iend)])
}

async function attach(page, files) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '画像を追加' }).click()
  await (await chooser).setFiles(files)
}

;(async () => {
  const browser = await chromium.launch()
  const { page, errors } = await login(browser)
  const uploads = []
  await page.route('https://mock.pds.test/xrpc/com.atproto.repo.uploadBlob', (route) => {
    const req = route.request()
    const body = req.postDataBuffer() || Buffer.alloc(0)
    uploads.push({ type: req.headers()['content-type'], size: body.length, body })
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        blob: {
          $type: 'blob',
          ref: { $link: 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku' },
          mimeType: req.headers()['content-type'],
          size: body.length,
        },
      }),
    })
  })

  // ---- #49 画像 ----
  await page.goto(BASE + '/post')
  await page.waitForTimeout(1000)
  const smallPng = withPngText(await makeImage(page, { width: 300, height: 200, type: 'image/png', alpha: true }), 'secret-location')
  const bigPng = await makeImage(page, { width: 1400, height: 1400, type: 'image/png', alpha: true, noise: true })
  const jpeg = await makeImage(page, { width: 400, height: 300, type: 'image/jpeg' })
  check(bigPng.length > 1_000_000, `大きな PNG (${bigPng.length} bytes) を用意`)
  await attach(page, [
    { name: 'small.png', mimeType: 'image/png', buffer: smallPng },
    { name: 'big.png', mimeType: 'image/png', buffer: bigPng },
    { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpeg },
  ])
  await page.getByLabel('本文').fill('画像のテスト')
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
  check(uploads.length === 3, `画像を 3 枚アップロード (${uploads.length})`)
  const [u1, u2, u3] = uploads
  check(
    u1?.type === 'image/png' && u1.size === smallPng.length - 12 - 'Comment\0secret-location'.length,
    `小さい PNG はそのまま (${u1?.type} ${u1?.size})`,
  )
  check(u1 && !u1.body.includes('secret-location'), 'PNG のテキストのメタデータは取り除く')
  check(
    u2 && (u2.type === 'image/png' || u2.type === 'image/webp') && u2.size <= 1_000_000,
    `大きな透過 PNG は透過を保つ形式で縮小 (${u2?.type} ${u2?.size})`,
  )
  check(u3?.type === 'image/jpeg' && u3.size <= jpeg.length, `JPEG はそのまま (${u3?.type} ${u3?.size} / ${jpeg.length})`)
  const record = posted.at(-1)?.record
  try {
    lexicons.assertValidRecord('app.bsky.feed.post', jsonToLex(record))
    check(
      record.embed.$type === 'app.bsky.embed.images' && record.embed.images[0].aspectRatio.width === 300,
      'images の投稿レコードは lexicon に合う',
    )
  } catch (e) {
    check(false, `lexicon の検証: ${e.message}`)
  }

  check(errors.length === 0, `JS エラーなし ${errors.join(' / ')}`)
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
