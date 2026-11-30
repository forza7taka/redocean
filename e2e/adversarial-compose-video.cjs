// いじわるテスト: 動画を付けた状態 (処理中・完了後) での画像の貼り付け・ドロップ (#184)。ffmpeg が必要
// 使い方: node e2e/adversarial-compose-video.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, login } = require('./helpers.cjs')
const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}
const CID = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'

;(async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'redocean-adv-')), 'v.mp4')
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc=size=320x180:rate=10',
    '-t',
    '1',
    '-pix_fmt',
    'yuv420p',
    file,
  ])
  const browser = await chromium.launch()
  const { page, errors } = await login(browser)
  let polls = 0
  await page.route('https://video.bsky.app/xrpc/**', async (route) => {
    const req = route.request()
    const nsid = new URL(req.url()).pathname.split('/').pop()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(b) })
    if (nsid === 'app.bsky.video.getUploadLimits') return json({ canUpload: true })
    if (nsid === 'app.bsky.video.uploadVideo') return json({ jobStatus: { jobId: 'j', did: 'x', state: 'JOB_STATE_CREATED' } })
    if (nsid === 'app.bsky.video.getJobStatus') {
      polls++
      await new Promise((r) => setTimeout(r, 1500))
      return json({
        jobStatus:
          polls < 3
            ? { jobId: 'j', did: 'x', state: 'JOB_STATE_ENCODING', progress: 30 }
            : {
                jobId: 'j',
                did: 'x',
                state: 'JOB_STATE_COMPLETED',
                blob: { $type: 'blob', ref: { $link: CID }, mimeType: 'video/mp4', size: 10 },
              },
      })
    }
    return route.fulfill({ status: 404, headers: cors, body: '{}' })
  })
  await page.goto(BASE + '/post')
  await page.getByLabel('本文').waitFor()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '動画・GIF を追加' }).click()
  await (await chooser).setFiles(file)
  await page.waitForTimeout(800)
  const jpeg = await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 50
    c.height = 50
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg'))
    return [...new Uint8Array(await b.arrayBuffer())]
  })
  const fire = (kind) =>
    page.evaluate(
      ({ kind, bytes }) => {
        const dt = new DataTransfer()
        dt.items.add(new File([new Uint8Array(bytes)], 'x.jpg', { type: 'image/jpeg' }))
        const ev =
          kind === 'paste'
            ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
            : new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
        document.querySelector('.compose__main textarea').dispatchEvent(ev)
        return ev.defaultPrevented
      },
      { kind, bytes: jpeg },
    )
  const p1 = await fire('paste')
  await page.waitForTimeout(300)
  const toast1 = await page
    .getByText('動画と画像は一緒に付けられません')
    .first()
    .isVisible()
    .catch(() => false)
  check(
    p1 && toast1 && (await page.locator('.compose__image').count()) === 0,
    `動画の処理中に画像を貼ると、付けずに理由を知らせる (${p1} ${toast1})`,
  )
  await page
    .getByText('動画の準備ができました')
    .waitFor({ timeout: 20000 })
    .catch(() => console.log('     (動画の準備完了まで進まなかった: 処理中のまま確認する)'))
  const d1 = await fire('drop')
  check(d1 && (await page.locator('.compose__image').count()) === 0, '動画の準備ができたあとのドロップも付けない')
  // 動画を外したら貼れる
  await page
    .getByRole('button', { name: /動画を削除|動画を外す/ })
    .first()
    .click()
    .catch(() => undefined)
  await page.waitForTimeout(300)
  await fire('paste')
  console.log(`     動画を外したあとの貼り付け: ${await page.locator('.compose__image').count()} 枚`)
  check(errors.length === 0, `JS エラーなし ${errors.join(' / ')}`)
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
