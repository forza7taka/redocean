// いじわるテスト: 2 つのタブで同時にドメインのミュートを足す (#193)。片方の追加が消えないか
// 使い方: node e2e/adversarial-domain-mute-tabs.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, login } = require('./helpers.cjs')
const { install } = require('./mock-pds.cjs')
;(async () => {
  const browser = await chromium.launch()
  const { page: a, ctx } = await login(browser)
  const b = await ctx.newPage()
  await install(b)
  for (const p of [a, b]) {
    await p.goto(BASE + '/settings/softMutes')
    await p.getByLabel('ドメインまたは URL').waitFor()
  }
  await a.getByLabel('ドメインまたは URL').fill('tab-a.example')
  await a.getByLabel('ドメインまたは URL').press('Enter')
  await a.waitForTimeout(300)
  await b.getByLabel('ドメインまたは URL').fill('tab-b.example')
  await b.getByLabel('ドメインまたは URL').press('Enter')
  await b.waitForTimeout(300)
  const stored = await a.evaluate(() => Object.values(JSON.parse(localStorage.getItem('redocean-settings')).mutedDomains || {}).flat())
  const ok = stored.includes('tab-a.example') && stored.includes('tab-b.example')
  console.log(`${ok ? 'OK  ' : 'NG  '} 2 つのタブで足した両方が残る (保存 ${JSON.stringify(stored)})`)
  await browser.close()
  process.exit(ok ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
