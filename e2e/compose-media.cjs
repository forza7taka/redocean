// 投稿画面のメディアの確認 (モック PDS): 画像を再圧縮しない・PNG の透過を保つ (#49)、動画の投稿 (#30)、予約投稿 (#53)、動画のダウンロード (#77)
// 動画サービス (video.bsky.app) はこのスクリプトの中で偽の応答を返す。動画の生成に ffmpeg を使う (なければ動画の確認は飛ばす)
// 使い方: node e2e/compose-media.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { lexicons, jsonToLex } = require('@atproto/api')
const { BASE, login, audit } = require('./helpers.cjs')
const { posted, calls, failNextPost } = require('./mock-pds.cjs')
const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

/** ffmpeg で小さな動画・GIF を作る。ffmpeg がなければ null */
function makeVideo(ext, args) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'redocean-video-')), `test.${ext}`)
  try {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args, file])
    return fs.readFileSync(file)
  } catch {
    return null
  }
}

const CID = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'

/** 動画サービスの偽物: getUploadLimits → uploadVideo → getJobStatus (2 回目で完了) */
async function installVideoService(page) {
  const log = []
  let polls = 0
  await page.route('https://video.bsky.app/xrpc/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const nsid = url.pathname.split('/').pop()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
    log.push({
      nsid,
      auth: req.headers()['authorization'],
      type: req.headers()['content-type'],
      params: Object.fromEntries(url.searchParams),
      size: req.postDataBuffer()?.length,
    })
    if (nsid === 'app.bsky.video.getUploadLimits') return json({ canUpload: true, remainingDailyVideos: 25, remainingDailyBytes: 10e9 })
    if (nsid === 'app.bsky.video.uploadVideo')
      return json({ jobStatus: { jobId: 'job1', did: url.searchParams.get('did'), state: 'JOB_STATE_CREATED' } })
    if (nsid === 'app.bsky.video.getJobStatus') {
      polls++
      return json({
        jobStatus:
          polls < 2
            ? { jobId: 'job1', did: 'did:plc:z72i7hdynmk6r22z27h6tvur', state: 'JOB_STATE_ENCODING', progress: 40 }
            : {
                jobId: 'job1',
                did: 'did:plc:z72i7hdynmk6r22z27h6tvur',
                state: 'JOB_STATE_COMPLETED',
                blob: { $type: 'blob', ref: { $link: CID }, mimeType: 'video/mp4', size: 8000 },
              },
      })
    }
    return route.fulfill({ status: 404, headers: cors, body: '{}' })
  })
  return {
    log,
    reset: () => {
      polls = 0
      log.length = 0
    },
  }
}

async function attachVideo(page, file) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '動画・GIF を追加' }).click()
  await (await chooser).setFiles(file)
}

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
  // WIDTH=390 などでスマートフォンの幅で確かめる
  const width = Number(process.env.WIDTH) || 1280
  const { page, errors } = await login(browser, { width, mobile: width < 600 })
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

  // ---- #184 画像の貼り付け・ドロップ・並べ替え ----
  await page.goto(BASE + '/post')
  await page.waitForTimeout(1000)
  const narrow = await makeImage(page, { width: 100, height: 50, type: 'image/jpeg' })
  const wide = await makeImage(page, { width: 200, height: 50, type: 'image/jpeg' })
  const fire = (type, name, bytes) =>
    page.evaluate(
      ({ type, name, bytes }) => {
        const dt = new DataTransfer()
        dt.items.add(new File([new Uint8Array(bytes)], name, { type: 'image/jpeg' }))
        const target = document.querySelector('.compose__main textarea')
        const ev =
          type === 'paste'
            ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
            : new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
        target.dispatchEvent(ev)
        return ev.defaultPrevented
      },
      { type, name, bytes: [...bytes] },
    )
  check(await fire('paste', 'pasted.jpg', narrow), '画像の貼り付けを受け取る (文字の貼り付けは妨げない)')
  check(await fire('drop', 'dropped.jpg', wide), '画像のドロップを受け取る')
  check((await page.locator('.compose__image').count()) === 2, '貼り付けとドロップで 2 枚になる')
  await page.getByRole('button', { name: '2 枚目の画像を前へ' }).click()
  const reorderViolations = await audit(page)
  check(reorderViolations.length === 0, `画像を並べ替える画面の axe 違反なし ${reorderViolations.map((v) => v.id).join(' ')}`)
  await page.getByLabel('本文').fill('並べ替えのテスト')
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
  const reordered = posted.at(-1)?.record?.embed?.images?.map((i) => i.aspectRatio.width)
  check(JSON.stringify(reordered) === '[200,100]', `並べ替えた順で送る (${JSON.stringify(reordered)})`)

  // ---- #95 5 枚以上はギャラリー (app.bsky.embed.gallery)。上限 10 枚 ----
  await page.goto(BASE + '/post')
  await page.waitForTimeout(1000)
  const small = await makeImage(page, { width: 160, height: 90, type: 'image/jpeg' })
  const many = Array.from({ length: 11 }, (_, i) => ({ name: `g${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: small }))
  await attach(page, many.slice(0, 6))
  await attach(page, many.slice(6))
  const attached = await page.locator('.compose__image').count()
  check(attached === 10, `画像は 10 枚まで付けられる (${attached})`)
  check(await page.getByRole('button', { name: '画像を追加' }).isDisabled(), '10 枚付けたら画像の追加ボタンを無効にする')
  const uploadsBefore = uploads.length
  await page.getByLabel('本文').fill('ギャラリーのテスト')
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForURL('**/home', { timeout: 60000 }).catch(() => undefined)
  check(uploads.length - uploadsBefore === 10, `画像を 10 枚アップロード (${uploads.length - uploadsBefore})`)
  const galleryRecord = posted.at(-1)?.record
  try {
    lexicons.assertValidRecord('app.bsky.feed.post', jsonToLex(galleryRecord))
    check(
      galleryRecord.embed.$type === 'app.bsky.embed.gallery' &&
        galleryRecord.embed.items.length === 10 &&
        galleryRecord.embed.items.every((i) => i.$type === 'app.bsky.embed.gallery#image' && i.aspectRatio.width === 160),
      'gallery の投稿レコードは lexicon に合い、各画像に aspectRatio が付く',
    )
  } catch (e) {
    check(false, `gallery の lexicon の検証: ${e.message}`)
  }

  // ---- #127 スレッドを続けて書いて一度に投稿 ----
  const postsOf = () => posted.filter((p) => p.collection === 'app.bsky.feed.post')
  await page.goto(BASE + '/post')
  await page.waitForTimeout(1000)
  await page.getByLabel('本文').fill('スレッド 1')
  await page.getByRole('button', { name: 'スレッドに追加' }).click()
  await page.getByLabel('2 件目', { exact: true }).fill('スレッド 2')
  await page.getByRole('button', { name: 'スレッドに追加' }).click()
  await page.getByLabel('3 件目', { exact: true }).fill('スレッド 3')
  const threadViolations = await audit(page)
  check(threadViolations.length === 0, `スレッドの投稿画面の axe 違反なし ${threadViolations.map((v) => v.id).join(' ')}`)
  const threadStart = postsOf().length
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
  const thread = postsOf().slice(threadStart)
  check(thread.length === 3, `3 件を投稿 (${thread.length})`)
  if (thread.length === 3) {
    const [p1, p2, p3] = thread.map((p) => p.record)
    check(!p1.reply && p2.reply && p3.reply, '2 件目以降は返信')
    check(p2.reply.root.uri === p2.reply.parent.uri && p3.reply.root.uri === p2.reply.root.uri, 'root はスレッドの起点のまま')
    check(p3.reply.parent.uri !== p2.reply.parent.uri, '3 件目は 2 件目への返信')
    try {
      for (const r of [p2, p3]) lexicons.assertValidRecord('app.bsky.feed.post', jsonToLex(r))
      check(true, 'スレッドの続きのレコードは lexicon に合う')
    } catch (e) {
      check(false, `スレッドの続きの lexicon の検証: ${e.message}`)
    }
  }

  // #195 連番を付ける
  await page.goto(BASE + '/post')
  await page.waitForTimeout(1000)
  await page.getByLabel('本文').fill('連番 A')
  await page.getByRole('button', { name: 'スレッドに追加' }).click()
  await page.getByLabel('2 件目', { exact: true }).fill('連番 B')
  await page.getByLabel(/連番を付ける/).check()
  const numStart = postsOf().length
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
  const numbered = postsOf()
    .slice(numStart)
    .map((p) => p.record.text)
  check(
    numbered.join('|') === ['連番 A', '1/2|連番 B', '2/2'].join(String.fromCharCode(10)),
    `連番を末尾に付ける (${JSON.stringify(numbered)})`,
  )

  // 途中で失敗したら、残りを画面に残して続きから投稿する
  await page.goto(BASE + '/post')
  await page.waitForTimeout(1000)
  await page.getByLabel('本文').fill('失敗 1')
  await page.getByRole('button', { name: 'スレッドに追加' }).click()
  await page.getByLabel('2 件目', { exact: true }).fill('失敗 2')
  await page.getByRole('button', { name: 'スレッドに追加' }).click()
  await page.getByLabel('3 件目', { exact: true }).fill('失敗 3')
  const failStart = postsOf().length
  // 1 件目は成功させ、2 件目を失敗させる
  let createCount = 0
  await page.route('https://mock.pds.test/xrpc/com.atproto.repo.createRecord', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}')
    if (body.collection === 'app.bsky.feed.post' && ++createCount === 2) failNextPost.count = 1
    await route.fallback()
  })
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForTimeout(3000)
  await page.unroute('https://mock.pds.test/xrpc/com.atproto.repo.createRecord')
  const afterFail = postsOf().slice(failStart)
  // 失敗した 2 件目も mock の posted には記録される (受け付けたが失敗を返した) ので、成功は 1 件目だけ
  check(afterFail.length === 2, `1 件目を投稿し 2 件目で失敗 (${afterFail.length})`)
  check((await page.getByLabel('本文').inputValue()) === '失敗 2', '失敗した 2 件目を本文に残す')
  check((await page.getByLabel('2 件目', { exact: true }).inputValue()) === '失敗 3', '残りを続きとして残す')
  check(
    await page.getByRole('alert').filter({ hasText: '1 件を投稿しました' }).isVisible(),
    '途中で失敗したことと投稿済みの件数を、画面の中で知らせる',
  )
  check(await page.getByRole('alert').filter({ hasText: 'mock failure' }).isVisible(), '失敗の理由も示す')
  check(await page.getByRole('button', { name: '下書きに保存' }).isDisabled(), '途中から続けるときは下書きに保存できない')
  const retryStart = postsOf().length
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
  const retried = postsOf()
    .slice(retryStart)
    .map((p) => p.record)
  check(retried.length === 2, `続きの 2 件を投稿 (${retried.length})`)
  check(
    retried.length === 2 &&
      retried[0].reply &&
      retried[0].reply.root.uri === retried[0].reply.parent.uri &&
      retried[1].reply.root.uri === retried[0].reply.root.uri,
    '続きは 1 件目への返信から再開し、root を保つ',
  )
  check(!retried.some((r) => r.text === '失敗 1'), '投稿済みの 1 件目を二重に投稿しない')

  // ---- #30 動画 ----
  const mp4 = makeVideo('mp4', ['-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=10', '-t', '2', '-pix_fmt', 'yuv420p'])
  const gif = makeVideo('gif', ['-f', 'lavfi', '-i', 'testsrc=size=120x80:rate=5', '-t', '1'])
  if (!mp4 || !gif) {
    console.log('SKIP ffmpeg がないため動画の確認を飛ばす')
  } else {
    const service = await installVideoService(page)
    await page.goto(BASE + '/post?video=1')
    await page.waitForTimeout(1000)
    await attachVideo(page, { name: 'clip.mp4', mimeType: 'video/mp4', buffer: mp4 })
    if (process.env.SHOT) {
      await page.getByText('動画を処理中…').waitFor({ timeout: 10000 })
      await page.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-progress.png'), fullPage: true })
    }
    await page.getByText('動画の準備ができました').waitFor({ timeout: 20000 })
    check(await page.getByRole('button', { name: '画像を追加' }).isDisabled(), '動画を付けると画像は追加できない')
    await page.getByLabel('動画の代替テキスト (ALT)').fill('テスト動画')
    await page.waitForTimeout(500)
    const violations = await audit(page)
    check(violations.length === 0, `動画を付けた投稿画面の axe 違反なし ${violations.join(' / ')}`)
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(scroll <= 0, `横スクロールなし (${scroll})`)
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })
    await page.getByLabel('本文').fill('動画のテスト')
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
    const upload = service.log.find((l) => l.nsid === 'app.bsky.video.uploadVideo')
    const auths = calls.filter((c) => c.nsid === 'com.atproto.server.getServiceAuth').map((c) => c.params)
    check(auths[0]?.aud === 'did:web:video.bsky.app' && auths[0]?.lxm === 'app.bsky.video.getUploadLimits', '上限の確認用のサービス認証')
    check(
      auths[1]?.lxm === 'com.atproto.repo.uploadBlob' && /^did:web:/.test(auths[1]?.aud),
      `アップロード用のサービス認証 (aud ${auths[1]?.aud})`,
    )
    check(
      upload?.auth === 'Bearer service-com.atproto.repo.uploadBlob' && upload?.type === 'video/mp4' && upload.size === mp4.length,
      'uploadVideo に動画を送る',
    )
    check(upload?.params.did === 'did:plc:z72i7hdynmk6r22z27h6tvur' && /\.mp4$/.test(upload?.params.name), 'did と name を付ける')
    const v = posted.at(-1)?.record
    try {
      lexicons.assertValidRecord('app.bsky.feed.post', jsonToLex(v))
      check(
        v.embed.$type === 'app.bsky.embed.video' &&
          v.embed.alt === 'テスト動画' &&
          v.embed.aspectRatio.width === 320 &&
          v.embed.video.ref.$link === CID,
        'video の投稿レコードは lexicon に合う (ALT・縦横比つき)',
      )
    } catch (e) {
      check(false, `lexicon の検証 (動画): ${e.message}`)
    }

    // GIF は presentation: gif で投稿する
    service.reset()
    await page.goto(BASE + '/post?video=2')
    await page.waitForTimeout(1000)
    await attachVideo(page, { name: 'anim.gif', mimeType: 'image/gif', buffer: gif })
    await page.getByText('動画の準備ができました').waitFor({ timeout: 20000 })
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
    const g = posted.at(-1)?.record
    check(g?.embed?.presentation === 'gif' && g.embed.aspectRatio?.width === 120, 'GIF は presentation: gif')
    check(/\.gif$/.test(service.log.find((l) => l.nsid === 'app.bsky.video.uploadVideo')?.params.name ?? ''), 'GIF も動画サービスに送る')
  }

  // ---- #53 予約投稿 ----
  await page.goto(BASE + '/post?schedule=1')
  await page.waitForTimeout(1000)
  await page.getByLabel('本文').fill('予約のテスト')
  await page.getByRole('button', { name: '予約投稿' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('投稿する日時').fill('2020-01-01T00:00')
  check(await dialog.getByRole('button', { name: '予約する' }).isDisabled(), '過去の日時は予約できない')
  await dialog.getByLabel('投稿する日時').fill('2099-01-01T00:00')
  check(await dialog.getByRole('button', { name: '予約する' }).isDisabled(), '1 年より先は予約できない')
  const soon = await page.evaluate(() => {
    const d = new Date(Date.now() + 3 * 3600e3)
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
  })
  await dialog.getByLabel('投稿する日時').fill(soon)
  await dialog.getByRole('button', { name: '予約する' }).click()
  await page.waitForTimeout(500)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-scheduled-posts') || '[]'))
  check(
    stored.length === 1 && stored[0].text === '予約のテスト' && stored[0].did === 'did:plc:z72i7hdynmk6r22z27h6tvur',
    '予約を端末に保存',
  )
  await page.getByRole('button', { name: '予約投稿 (1)' }).click()
  await page.waitForTimeout(500)
  {
    const v = await audit(page)
    check(v.length === 0, `予約のダイアログの axe 違反なし ${v.join(' / ')}`)
  }
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-schedule.png'), fullPage: true })
  await page.getByRole('dialog').getByRole('button', { name: '予約を取り消す' }).click()
  await page.waitForTimeout(300)
  check((await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-scheduled-posts') || '[]'))).length === 0, '予約を取り消せる')
  await page.keyboard.press('Escape')

  // 時刻を過ぎた予約 (タブを閉じていた間の分) は、開いている間に投稿される
  const before = posted.length
  await page.evaluate(() =>
    localStorage.setItem(
      'redocean-scheduled-posts',
      JSON.stringify([
        {
          id: 'e2e1',
          did: 'did:plc:z72i7hdynmk6r22z27h6tvur',
          text: '予約した投稿 #redocean',
          langs: ['ja'],
          interaction: { reply: 'everyone', rules: [], disableQuotes: true },
          scheduledAt: new Date(Date.now() - 60e3).toISOString(),
          createdAt: new Date().toISOString(),
        },
      ]),
    ),
  )
  await page.goto(BASE + '/home')
  for (let i = 0; i < 40 && posted.length === before; i++) await page.waitForTimeout(1000)
  await page.waitForTimeout(1000)
  const created = posted.slice(before)
  const sp = created.find((p) => p.collection === 'app.bsky.feed.post')?.record
  check(sp?.text === '予約した投稿 #redocean', '時刻を過ぎた予約を投稿した')
  check(
    created.some((p) => p.collection === 'app.bsky.feed.postgate'),
    '予約した「引用を許可しない」も設定する (postgate)',
  )
  try {
    lexicons.assertValidRecord('app.bsky.feed.post', jsonToLex(sp))
    check(
      sp.facets?.[0]?.features?.[0]?.$type === 'app.bsky.richtext.facet#tag',
      '予約投稿のレコードは lexicon に合う (ハッシュタグの facet つき)',
    )
  } catch (e) {
    check(false, `lexicon の検証 (予約): ${e.message}`)
  }
  check((await page.evaluate(() => localStorage.getItem('redocean-scheduled-posts'))) === '[]', '投稿した予約は一覧から消える')

  // ---- #77 動画のダウンロード (実在の公開投稿の動画を、投稿者の PDS から取得する。ネットワークが必要) ----
  {
    const feed = await (
      await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&filter=posts_with_video&limit=10')
    ).json()
    const item = feed.feed?.find((f) => /app\.bsky\.embed\.(video|recordWithMedia)#view/.test(f.post.embed?.$type ?? ''))
    if (!item) {
      console.log('SKIP 動画のある投稿が見つからない')
    } else {
      await page.goto(BASE + '/thread/' + encodeURIComponent(item.post.uri))
      await page.waitForTimeout(2000)
      await page.getByRole('button', { name: 'その他の操作' }).first().click()
      const menuItem = page.getByRole('menuitem', { name: '動画をダウンロード' }).or(page.getByText('動画をダウンロード'))
      await page.waitForTimeout(600)
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-download.png'), fullPage: false })
      const download = page.waitForEvent('download', { timeout: 60000 })
      await menuItem.first().click()
      const d = await download
      const file = await d.path()
      const head = fs.readFileSync(file).subarray(4, 8).toString()
      check(
        /^bsky\.app-[a-z0-9]+\.mp4$/.test(d.suggestedFilename()) && head === 'ftyp',
        `元の mp4 を保存 (${d.suggestedFilename()} ${fs.statSync(file).size} bytes)`,
      )
    }
  }

  check(errors.length === 0, `JS エラーなし ${errors.join(' / ')}`)
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
