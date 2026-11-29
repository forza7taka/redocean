// 本番ビルドの CSP を効かせたまま主な画面を開き、CSP による読み込みの拒否がないことを確かめる (#139)
// 使い方: npm run build && npx vite preview --host 127.0.0.1 --port 4173 のあと node e2e/csp.cjs
const { chromium } = require('playwright')
const { BASE, login } = require('./helpers.cjs')

const PAGES = ['/home', '/search', '/notification', '/profile/bsky.app', '/post', '/settings', '/bookmarks', '/messages', '/privacypolicy']

;(async () => {
  const browser = await chromium.launch()
  let failed = false
  try {
    const { ctx, page, errors } = await login(browser, { csp: true })
    const violations = []
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) violations.push(m.text())
    })
    const hasCsp = await page.evaluate(() => Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy"]')))
    if (!hasCsp) {
      console.log('NG  CSP の meta 要素がない')
      failed = true
    }
    for (const path of PAGES) {
      violations.length = 0
      await page.goto(BASE + path)
      await page.waitForTimeout(1500)
      const ok = violations.length === 0
      if (!ok) failed = true
      console.log(`${ok ? 'OK' : 'NG'}  ${path}  ${violations.slice(0, 3).join(' | ')}`)
    }
    if (errors.length) {
      failed = true
      console.log('page errors:', errors.slice(0, 5))
    }
    await ctx.close()
  } finally {
    await browser.close()
  }
  console.log(failed ? 'CSP NG' : 'CSP all OK')
  process.exit(failed ? 1 : 0)
})()
