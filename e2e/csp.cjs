// 本番ビルドの CSP を効かせたまま主な画面を開き、CSP による読み込みの拒否がないことを確かめる (#139)
// 使い方: npm run build && npx vite preview --host 127.0.0.1 --port 4173 のあと node e2e/csp.cjs
const { chromium } = require('playwright')
const { BASE, login } = require('./helpers.cjs')

// CSP の違反を、ブラウザの文言によらずイベントで集める
const COLLECT = () => {
  window.__cspViolations = []
  document.addEventListener('securitypolicyviolation', (e) => window.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`))
}

const PAGES = ['/home', '/search', '/notification', '/profile/bsky.app', '/post', '/settings', '/bookmarks', '/messages', '/privacypolicy']

;(async () => {
  const browser = await chromium.launch()
  let failed = false
  try {
    // ログイン前の画面 (ログインしていない新しい端末)
    {
      const ctx = await browser.newContext()
      const page = await ctx.newPage()
      await page.addInitScript(COLLECT)
      await page.goto(BASE + '/')
      await page.waitForTimeout(1500)
      const v = await page.evaluate(() => window.__cspViolations)
      if (v.length) failed = true
      console.log(`${v.length ? 'NG' : 'OK'}  / (ログイン前)  ${v.slice(0, 3).join(' | ')}`)
      await ctx.close()
    }

    // ログイン処理の途中から集める (login() の前に登録する)
    const { ctx, page, errors } = await login(browser, { csp: true, init: COLLECT })
    const violations = []
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) violations.push(m.text())
    })
    const during = await page.evaluate(() => window.__cspViolations)
    if (during.length) failed = true
    console.log(`${during.length ? 'NG' : 'OK'}  ログイン処理  ${during.slice(0, 3).join(' | ')}`)
    const hasCsp = await page.evaluate(() => Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy"]')))
    if (!hasCsp) {
      console.log('NG  CSP の meta 要素がない')
      failed = true
    }
    for (const path of PAGES) {
      violations.length = 0
      await page.goto(BASE + path)
      await page.waitForTimeout(1500)
      const events = await page.evaluate(() => window.__cspViolations)
      violations.push(...events)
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
