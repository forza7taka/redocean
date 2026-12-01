// 追加・変更した画面を PC とスマートフォンの幅で開き、スクリーンショット・axe・横スクロールを確認する
// 使い方: node e2e/shots.cjs /settings /profile/bsky.app [--logged-out] [--narrow]
//   --logged-out: ログインせずに開く (ログイン画面など)
//   --narrow:     最小幅 320px でも確認する
//   --two-accounts: 2 つ目のアカウント (atproto.com) でもログインしてから開く (複数アカウントの機能)
const { chromium } = require('playwright')
const { BASE, OUT, login, addSecondAccount, audit } = require('./helpers.cjs')

const args = process.argv.slice(2)
const paths = args.filter((a) => a.startsWith('/'))
const loggedOut = args.includes('--logged-out')
const twoAccounts = args.includes('--two-accounts')
const sizes = [[1280, false, 'pc'], [390, true, 'sp'], ...(args.includes('--narrow') ? [[320, true, 'sp320']] : [])]

if (!paths.length) {
  console.error('usage: node e2e/shots.cjs /path [/path ...] [--logged-out] [--narrow] [--two-accounts]')
  process.exit(2)
}

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  for (const [width, mobile, tag] of sizes) {
    let page
    let errors = []
    if (loggedOut) {
      const ctx = await browser.newContext({
        bypassCSP: true,
        viewport: { width, height: 900 },
        locale: 'ja-JP',
        isMobile: mobile,
        hasTouch: mobile,
      })
      page = await ctx.newPage()
      page.on('pageerror', (e) => errors.push(e.message))
    } else {
      ;({ page, errors } = await login(browser, { width, mobile }))
      if (twoAccounts) await addSecondAccount(page)
    }
    for (const p of paths) {
      await page.goto(BASE + p)
      await page.waitForTimeout(2500)
      const violations = await audit(page)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      const file = `${OUT}/shot-${tag}${p.replace(/[^a-z0-9]+/gi, '_')}.png`
      await page.screenshot({ path: file, fullPage: true })
      const ok = violations.length === 0 && !overflow
      if (!ok) failed++
      console.log(
        `${ok ? 'OK ' : 'NG '} ${tag} ${p} -> ${file}`,
        violations.length ? violations : '',
        overflow ? 'horizontal-overflow' : '',
      )
    }
    if (errors.length) {
      failed++
      console.log(`NG  ${tag} page errors:`, errors)
    }
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK — スクリーンショットを開いて、崩れ・切れ・重なりを目で確認すること')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
