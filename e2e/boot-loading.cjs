// 起動時 (セッションの再開・設定の読み込み中) に読み込み中の印が出て、終わると消えることを確かめる (#281)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

const sizes = [
  [1280, false, 'pc'],
  [390, true, 'sp'],
  [320, true, 'sp320'],
]
const PREFS = '**/xrpc/app.bsky.actor.getPreferences*'

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  const check = (name, ok, detail = '') => {
    if (!ok) failed++
    console.log(`${ok ? 'OK ' : 'NG '} ${name} ${detail}`)
  }
  await Promise.all(
    sizes.map(async ([width, mobile, tag]) => {
      const { page, errors } = await login(browser, { width, mobile })
      const spinner = page.locator('#main').getByRole('progressbar', { name: '読み込み中' })
      const tabs = page.locator('#main').getByText('Following').first()

      // 遅い応答: 印が出て、終わると消える
      let release
      const gate = new Promise((r) => (release = r))
      await page.route(PREFS, async (route) => {
        await gate
        await route.fallback()
      })
      await page.goto(BASE + '/home', { waitUntil: 'commit' })
      await spinner.waitFor({ timeout: 10000 })
      // 設定を読む前に、投稿などの本文を出さない
      check(`${tag} 遅いときに印だけが出る`, (await page.locator('#main > *').count()) === 1)
      const violations = await audit(page)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      check(`${tag} axe と横スクロール`, !violations.length && !overflow, violations.join(' / '))
      await page.screenshot({ path: `${OUT}/boot-${tag}.png` })
      release()
      await tabs.waitFor({ timeout: 10000 })
      check(`${tag} 終わると消えてホームが出る`, (await page.locator('#main > .d-flex > .v-progress-circular').count()) === 0)
      await page.unroute(PREFS)

      // 設定の読み込みに失敗: 印が残り続けない
      await page.route(PREFS, async (route) => {
        await new Promise((r) => setTimeout(r, 600))
        await route.abort()
      })
      await page.goto(BASE + '/home', { waitUntil: 'commit' })
      await spinner.waitFor({ timeout: 10000 })
      await page.locator('#main > :not(.d-flex)').first().waitFor({ timeout: 20000 })
      check(`${tag} 失敗しても画面に進む`, (await page.locator('#main > .d-flex > .v-progress-circular').count()) === 0)
      await page.unroute(PREFS)

      // 画面のファイルの読み込みに失敗 (最初の遷移がエラーで終わる): 印が残り続けない
      const chunk = '**/assets/HomeView-*.js'
      await page.route(chunk, async (route) => {
        await new Promise((r) => setTimeout(r, 1500))
        await route.abort()
      })
      // Service Worker に保存したファイルが使われると失敗を起こせないので、先に消す
      await page.evaluate(async () => {
        for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister()
        for (const k of await caches.keys()) await caches.delete(k)
      })
      const before = errors.length
      await page.goto(BASE + '/home', { waitUntil: 'commit' })
      await spinner.waitFor({ timeout: 10000 })
      await spinner.waitFor({ state: 'detached', timeout: 10000 })
      check(`${tag} 画面のファイルの失敗でも印が消える`, true)
      errors.splice(before) // わざと起こした失敗の分は数えない
      check(`${tag} 実行時エラーなし`, !errors.length, errors.join(' / '))
    }),
  )
  await browser.close()
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
