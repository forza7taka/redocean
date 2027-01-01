// #155 通知が見出しのボタンを覆わない・#274 動画の保存の進行と失敗の知らせ
// 使い方: BASE_URL=http://127.0.0.1:4173 node e2e/toasts.cjs
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { failNextPost } = require('./mock-pds.cjs')

let failed = 0
const check = (ok, label) => {
  console.log(`${ok ? 'OK ' : 'NG '} ${label}`)
  if (!ok) failed++
}
const toast = (page, text) => page.locator('.v-snackbar__wrapper').filter({ hasText: text })
const noScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function main() {
  const feed = await (
    await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&filter=posts_with_video&limit=10')
  ).json()
  const video = feed.feed.find((f) => /app\.bsky\.embed\.(video|recordWithMedia)#view/.test(f.post.embed?.$type ?? ''))
  const browser = await chromium.launch()
  for (const [width, height, mobile] of [
    [1280, 800, false],
    [390, 844, true],
    [320, 640, true],
  ]) {
    const { ctx, page, errors } = await login(browser, { width, height, mobile })
    // 投稿に失敗させて、通知を出す
    await page.goto(BASE + '/post')
    await page.getByRole('textbox', { name: '本文' }).fill('通知の位置')
    failNextPost.count = 1
    const send = page.getByRole('button', { name: '投稿する', exact: true })
    await send.click()
    const error = page.locator('.v-snackbar__wrapper').first()
    await error.waitFor()
    await page.waitForTimeout(600)
    const e = await error.boundingBox()
    const b = await send.boundingBox()
    check(e.y >= b.y + b.height, `${width}px: 通知は「投稿する」より下 (${b.y + b.height} → ${e.y})`)
    check(e.x >= 0 && e.x + e.width <= width, `${width}px: 通知が画面に収まる`)
    await send.click({ trial: true, timeout: 2000 }).then(
      () => check(true, `${width}px: 通知が出ている間も「投稿する」を押せる`),
      () => check(false, `${width}px: 通知が出ている間も「投稿する」を押せる`),
    )
    await page.screenshot({ path: `${OUT}/toast-post-${width}.png` })

    if (!video) console.log('SKIP 動画のある投稿が見つからない')
    else {
      // 取得を待たせ、あとで失敗させる
      let finish
      await page.route('**/xrpc/com.atproto.sync.getBlob*', async (route) => {
        await new Promise((r) => (finish = r))
        await route.fulfill({ status: 500, body: '' })
      })
      await page.goto(BASE + '/thread/' + encodeURIComponent(video.post.uri))
      await page.waitForTimeout(2000)
      const save = async () => {
        await page.getByRole('button', { name: 'その他の操作' }).first().click()
        await page.getByText('動画をダウンロード', { exact: true }).first().click()
      }
      await save()
      const working = toast(page, '動画をダウンロードしています')
      await page.waitForTimeout(6500)
      check(await working.isVisible(), `${width}px: 6 秒たっても、取得中なら知らせが残る`)
      check(await working.locator('.v-progress-circular').isVisible(), `${width}px: 回る印がある`)
      // 取得中に出た別の通知は、下に並ぶ (リンクのコピー)
      await page.getByRole('button', { name: 'その他の操作' }).first().click()
      await page
        .getByText(/リンクをコピー/)
        .first()
        .click()
      const other = page.locator('.v-snackbar[data-below] .v-snackbar__wrapper')
      await other
        .first()
        .waitFor({ timeout: 10000 })
        .catch(async (e) => {
          // まれに出ないことがあった (原因は不明)。次に起きたときに調べられるよう、画面を残す
          await page.screenshot({ path: `${OUT}/toast-missing-${width}.png` })
          throw e
        })
      // マウスを重ねて、通知を残しておく (残っていても、失敗は待たずに知らせることを下で確かめる)
      if (!mobile) await other.first().hover()
      await page.waitForTimeout(600)
      const w = await working.boundingBox()
      const o = await other.first().boundingBox()
      check(o.y >= w.y + w.height, `${width}px: 取得中に出た通知は、待たずに下に並ぶ`)
      const violations = await audit(page)
      check(violations.length === 0, `${width}px: axe 違反 0 件 ${violations.join(' ')}`)
      check(await noScroll(page), `${width}px: 横スクロールなし`)
      await page.screenshot({ path: `${OUT}/toast-video-${width}.png` })
      if (!mobile) check(await other.first().isVisible(), `${width}px: 失敗の直前に、別の通知が残っている`)
      finish()
      const ng = toast(page, '動画をダウンロードできませんでした')
      await ng.waitFor({ timeout: 2000 }).then(
        () => check(true, `${width}px: 失敗したらすぐ知らせる`),
        () => check(false, `${width}px: 失敗したらすぐ知らせる`),
      )
      await page.waitForTimeout(600)
      check((await working.count()) === 0, `${width}px: 取得中の知らせは消える`)
      const n = await ng.boundingBox()
      check(Math.abs(n.y - w.y) < 2, `${width}px: 失敗の知らせは同じ位置に出る`)
      await page.screenshot({ path: `${OUT}/toast-video-failed-${width}.png` })

      if (width === 1280) {
        // 別のタブを見ている間は、失敗の知らせを残す (8 秒で消えない)
        const hide = (hidden) =>
          page.evaluate((h) => {
            Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true })
            document.dispatchEvent(new Event('visibilitychange'))
          }, hidden)
        await hide(true)
        await page.waitForTimeout(9000)
        check(await ng.isVisible(), '別のタブを見ている間は、失敗の知らせが残る')
        await hide(false)
        // 失敗の知らせが出ている間にやり直し、成功したら、知らせは消えるだけ
        await page.unroute('**/xrpc/com.atproto.sync.getBlob*')
        await page.route('**/xrpc/com.atproto.sync.getBlob*', (route) => route.fulfill({ status: 200, body: 'x' }))
        const download = page.waitForEvent('download', { timeout: 10000 })
        await save()
        await download
        await page.waitForTimeout(800)
        check((await working.count()) === 0, '保存できたら、知らせは消える')
        check((await ng.count()) === 0, '保存できたら、前の失敗の知らせも出ない')
      }
    }
    check(errors.length === 0, `${width}px: JS エラーなし ${errors.join(' ')}`)
    await ctx.close()
  }
  await browser.close()
}

main().then(
  () => {
    console.log(failed ? `NG ${failed} 件` : 'すべて OK')
    process.exit(failed ? 1 : 0)
  },
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
