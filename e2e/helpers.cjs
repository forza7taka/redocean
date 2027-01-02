// E2E の共通処理: ログイン (モック PDS)、axe-core によるアクセシビリティ検査、エラーの収集
const fs = require('fs')
const path = require('path')
const { install } = require('./mock-pds.cjs')

// OAuth (開発用ループバック) の入口は 127.0.0.1 でのみ出るため、127.0.0.1 で開く
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173'
const OUT = process.env.OUT || path.join(__dirname, 'out')
fs.mkdirSync(OUT, { recursive: true })

const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

/** 画面を開くのが時間切れになったときに、終わっていない通信を書き出す (議事録 91) */
function reportPending(page) {
  const open = new Map()
  page.on('request', (r) => open.set(r, Date.now()))
  for (const e of ['requestfinished', 'requestfailed']) page.on(e, (r) => open.delete(r))
  const goto = page.goto.bind(page)
  page.goto = async (...args) => {
    try {
      return await goto(...args)
    } catch (e) {
      if (e.name !== 'TimeoutError') throw e
      const rows = [...open].map(([r, at]) => `  ${Date.now() - at}ms ${r.resourceType()} ${r.url().split(/[?#]/)[0].slice(0, 120)}`)
      console.error(`開けなかったとき、終わっていない通信 ${rows.length} 件:\n${rows.join('\n')}`)
      throw e
    }
  }
}

/** 新しい端末 (ブラウザのコンテキスト) を作り、モック PDS で bsky.app としてログインする */
async function login(browser, { width = 1280, height = 900, mobile = false, csp = false, init } = {}) {
  const ctx = await browser.newContext({
    // axe-core を差し込むため、通常は CSP を無視する (csp: true のときは本番と同じく CSP を効かせる)
    bypassCSP: !csp,
    viewport: { width, height },
    locale: 'ja-JP',
    isMobile: mobile,
    hasTouch: mobile,
    acceptDownloads: true,
  })
  const page = await ctx.newPage()
  // init: ページを開く前に入れるスクリプト (CSP の違反を集めるなど)
  if (init) await page.addInitScript(init)
  await install(page)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  reportPending(page)
  await page.goto(BASE + '/')
  await page.getByLabel('ハンドルまたはメールアドレス').fill('bsky.app')
  await page.getByLabel('アプリパスワード').fill('abcd-efgh-ijkl-mnop')
  await page.getByText('詳細設定（独自サーバ）').click()
  await page.getByRole('combobox', { name: 'サーバ（PDS）' }).fill('https://mock.pds.test')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await page.waitForURL('**/home')
  await page.waitForTimeout(2000)
  return { ctx, page, errors }
}

/**
 * 2 つ目のアカウント (atproto.com) でもログインし、表示中のアカウントを自分 (bsky.app) に戻す (#106・#177・#103)。
 * ログインの画面からアカウントを足すと、足したアカウントが表示中になるため
 */
async function addSecondAccount(page) {
  await page.goto(BASE + '/?redirect=%2Fhome')
  await page.getByLabel('ハンドルまたはメールアドレス').fill('atproto.com')
  await page.getByLabel('アプリパスワード').fill('abcd-efgh-ijkl-mnop')
  await page.getByText('詳細設定（独自サーバ）').click()
  await page.getByRole('combobox', { name: 'サーバ（PDS）' }).fill('https://mock.pds.test')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await page.waitForURL('**/home')
  await page.goto(BASE + '/?redirect=%2Fhome')
  await page.locator('.account-list .v-list-item').filter({ hasText: '@bsky.app' }).click()
  await page.waitForURL((u) => u.pathname !== '/')
  await page.waitForTimeout(1000)
}

/** WCAG 2.2 AA の違反を返す (0 件が目標) */
async function audit(page) {
  await page.addScriptTag({ content: axeSrc })
  return page.evaluate(async () =>
    // eslint-disable-next-line no-undef
    (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
      (v) => `${v.impact} ${v.id} x${v.nodes.length} ${v.nodes[0]?.target.join(' ')}`,
    ),
  )
}

module.exports = { BASE, OUT, login, addSecondAccount, audit }
