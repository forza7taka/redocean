// 戻ったときに新着を読み直す (#212) の確認 (モック PDS)
// 1. タブを裏に回して 10 秒以上たってから戻すと、次の定期更新 (60 秒) を待たずにタイムラインを取りに行く
// 2. 投稿してタイムラインに戻ると、すぐと少しあと (AppView への反映待ち) にタイムラインを取りに行く
// 使い方: node e2e/feed-resume.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, login } = require('./helpers.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

;(async () => {
  const browser = await chromium.launch()
  const { page, errors } = await login(browser, { width: 390, mobile: true })
  const timeline = []
  page.on('request', (r) => {
    if (r.url().includes('app.bsky.feed.getTimeline') && !r.url().includes('cursor=')) timeline.push(Date.now())
  })
  const setVisibility = (state) =>
    page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)

  // 1. 裏に回して戻す
  await page.waitForTimeout(1000)
  await setVisibility('hidden')
  await page.waitForTimeout(11000)
  const before = timeline.length
  await setVisibility('visible')
  await page.waitForTimeout(1500)
  check(timeline.length > before, `裏から戻ったらすぐ読み直す (${timeline.length - before} 回)`)

  // すぐに裏に回して戻したときは読み直さない (前の更新から 10 秒未満)
  const before2 = timeline.length
  await setVisibility('hidden')
  await setVisibility('visible')
  await page.waitForTimeout(1000)
  check(timeline.length === before2, `前の更新から間もないときは読み直さない (${timeline.length - before2} 回)`)

  // 2. 投稿して戻る
  await page.getByRole('link', { name: '新規投稿' }).or(page.locator('.compose-fab')).first().click()
  await page.getByLabel('本文').fill('戻ったときの読み直しのテスト')
  const before3 = timeline.length
  await page.getByRole('button', { name: '投稿する' }).click()
  await page.waitForURL('**/home', { timeout: 30000 })
  await page.waitForTimeout(1000)
  const right = timeline.length - before3
  await page.waitForTimeout(3000)
  const later = timeline.length - before3
  check(right >= 1, `投稿して戻ったらすぐ読み直す (${right} 回)`)
  check(later >= 2, `少しあとにもう一度読み直す (合計 ${later} 回)`)
  check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)

  await browser.close()
  console.log(failed ? `失敗 ${failed} 件` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
