// 表示言語ごとに主要画面を PC・390px・320px で開き、axe・横スクロール・訳し忘れ (キーがそのまま出ている) を確認する
// 使い方: node e2e/i18n.cjs [es de pt-BR fr ko]
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

const locales = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const LOCALES = locales.length ? locales : ['es', 'de', 'pt-BR', 'fr', 'ko']
const PAGES = ['/home', '/post', '/settings', '/profile/bsky.app', '/messages', '/notification']
// 文言のキーがそのまま表示されていないか (例: "settings.feature.chat")
const KEY_PATTERN =
  /\b(common|nav|settings|post|profile|chat|compose|feeds|search|moderation|login|starterPack|lists|deck|feedReading|feedsPlus|moderationPlus|composePlus|displayPlus|emojiPicker|profileLinks|ageAssurance)\.[a-zA-Z]+(\.[a-zA-Z]+)*\b/

async function setLocale(page, code) {
  await page.evaluate((c) => {
    const raw = localStorage.getItem('redocean-settings')
    const s = raw ? JSON.parse(raw) : {}
    s.locale = c
    localStorage.setItem('redocean-settings', JSON.stringify(s))
  }, code)
}

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    for (const code of LOCALES) {
      await setLocale(page, code)
      for (const p of PAGES) {
        await page.goto(BASE + p)
        await page.waitForTimeout(1800)
        const lang = await page.evaluate(() => document.documentElement.lang)
        const violations = await audit(page)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
        const text = await page.evaluate(() => document.body.innerText)
        const rawKey = (text.match(KEY_PATTERN) || [])[0]
        const file = `${OUT}/i18n-${code}-${tag}${p.replace(/[^a-z0-9]+/gi, '_')}.png`
        await page.screenshot({ path: file })
        const ok = lang === code && !violations.length && !overflow && !rawKey
        if (!ok) failed++
        console.log(
          `${ok ? 'OK ' : 'NG '} ${code} ${tag} ${p}`,
          lang !== code ? `lang=${lang}` : '',
          violations.length ? violations : '',
          overflow ? 'horizontal-overflow' : '',
          rawKey ? `raw-key:${rawKey}` : '',
        )
      }
    }
    if (errors.length) {
      failed++
      console.log(`NG  ${tag} page errors:`, errors)
    }
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
