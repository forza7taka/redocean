// 主要画面を PC / スマートフォン幅で開き、JS エラーと axe-core の違反を確認する
// 使い方: npm run build && npx vite preview --host 127.0.0.1 --port 4173 & node e2e/smoke.cjs
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

const PAGES = [
  '/home',
  '/search',
  '/notification',
  '/profile/bsky.app',
  '/post',
  '/settings',
  '/settings/moderation',
  '/customFeedList',
  '/bookmarks',
  '/messages',
  '/messages/c1',
  '/starter-pack/bsky.app/3mzdvli2fkq23',
]

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  // ログイン前のログイン画面 (OAuth とアプリパスワードのフォーム)
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
  ]) {
    const ctx = await browser.newContext({ bypassCSP: true, viewport: { width, height: 900 }, locale: 'ja-JP', isMobile: mobile })
    const page = await ctx.newPage()
    await page.goto(BASE + '/')
    await page.waitForTimeout(2000)
    const violations = await audit(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    const hasOAuth = (await page.getByRole('button', { name: 'Bluesky でログイン' }).count()) > 0
    await page.screenshot({ path: `${OUT}/${tag}_login.png` })
    const ok = violations.length === 0 && !overflow && hasOAuth
    if (!ok) failed++
    console.log(
      `${ok ? 'OK ' : 'NG '} ${tag} / (logged out)`,
      violations.length ? violations : '',
      overflow ? 'horizontal-overflow' : '',
      hasOAuth ? '' : 'no-oauth-form',
    )
    await ctx.close()
  }
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    for (const p of PAGES) {
      await page.goto(BASE + p)
      await page.waitForTimeout(2000)
      const violations = await audit(page)
      // 横スクロールが出ていないか (スマートフォン幅の崩れ)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      const name = p.replace(/[^a-z0-9]+/gi, '_')
      await page.screenshot({ path: `${OUT}/${tag}${name}.png` })
      const ok = violations.length === 0 && !overflow
      if (!ok) failed++
      console.log(`${ok ? 'OK ' : 'NG '} ${tag} ${p}`, violations.length ? violations : '', overflow ? 'horizontal-overflow' : '')
    }
    if (errors.length) {
      failed++
      console.log(`NG  ${tag} page errors:`, errors)
    }
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s). screenshots: ${OUT}` : `\nall OK. screenshots: ${OUT}`)
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
