// いじわるテスト: プロフィールの数を隠す (#163)、通知・DM の時刻の title (#164)
// 使い方: node e2e/adversarial-profile-time.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, login, audit } = require('./helpers.cjs')
const { notifications } = require('./mock-pds.cjs')
const A = { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', handle: 'atproto.com', displayName: 'AT Protocol' }
for (const [i, at] of [new Date().toISOString(), '2020-02-29T23:59:59.999Z', '2026-11-30T00:00:00+09:00'].entries())
  notifications.push({
    uri: 'at://' + A.did + '/app.bsky.graph.follow/3lnot' + i,
    cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
    author: A,
    reason: 'follow',
    record: { $type: 'app.bsky.graph.follow', subject: 'did:plc:z72i7hdynmk6r22z27h6tvur', createdAt: at },
    isRead: false,
    indexedAt: at,
    labels: [],
  })

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}
async function setDisplay(page, patch) {
  await page.evaluate((patch) => {
    const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
    s.display = { ...(s.display || {}), ...patch }
    localStorage.setItem('redocean-settings', JSON.stringify(s))
  }, patch)
}

;(async () => {
  const browser = await chromium.launch()
  for (const width of [1280, 320]) {
    const { page, ctx, errors } = await login(browser, { width, height: 800, mobile: width < 600 })
    // #163
    await setDisplay(page, { hideProfileCounts: true })
    for (const handle of ['bsky.app', 'atproto.com']) {
      await page.goto(`${BASE}/profile/${handle}`)
      await page.locator('.profile__stats').waitFor({ timeout: 15000 })
      await page.waitForTimeout(500)
      const stats = await page.locator('.profile__stats').innerText()
      check(!/\d/.test(stats), `${width}px ${handle}: 数を隠すと数字が出ない (${JSON.stringify(stats)})`)
      const links = await page.locator('.profile__stats a').count()
      check(links === 2, `${width}px ${handle}: フォロワー・フォローのリンクは残る (${links})`)
      const body = await page.locator('main').innerText()
      const leak = body.match(/\d[\d,.]*\s*(人の)?(フォロワー|フォロー中|投稿)/)
      console.log(`     ${width}px ${handle}: 本文の中の数の残り ${leak ? JSON.stringify(leak[0]) : 'なし'}`)
    }
    // キーボードで「フォロワー」へ
    await page.locator('.profile__stats a').first().focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(800)
    check(/followers/.test(page.url()), `${width}px キーボードでフォロワーの一覧へ移れる (${page.url()})`)
    const v = await audit(page)
    console.log(`     ${width}px フォロワー一覧の axe: ${v.join(' / ') || 'なし'}`)
    await setDisplay(page, { hideProfileCounts: false })
    await page.goto(`${BASE}/profile/bsky.app`)
    await page.locator('.profile__stats').waitFor({ timeout: 15000 })
    check(/\d/.test(await page.locator('.profile__stats').innerText()), `${width}px 設定を戻すと数が出る`)

    // #164
    await page.goto(`${BASE}/notification`)
    await page.waitForTimeout(3000)
    const nt = await page.$$eval('main time', (els) => els.map((e) => [e.getAttribute('datetime'), e.getAttribute('title')]))
    check(
      nt.length > 0 && nt.every(([d, t]) => t && t.length > 0),
      `${width}px 通知の時刻すべてに title (${nt.length} 件、例 ${JSON.stringify(nt[0])})`,
    )
    await page.goto(`${BASE}/messages`)
    await page.waitForTimeout(2500)
    const ct = await page.$$eval('main time', (els) => els.map((e) => [e.getAttribute('datetime'), e.getAttribute('title')]))
    check(
      ct.every(([, t]) => t),
      `${width}px DM 一覧の時刻に title (${ct.length} 件、例 ${JSON.stringify(ct[0])})`,
    )
    await page
      .locator('main a[href*="/messages/"]')
      .first()
      .click()
      .catch(() => undefined)
    await page.waitForTimeout(2500)
    const mt = await page.$$eval('main time', (els) => els.map((e) => [e.getAttribute('datetime'), e.getAttribute('title'), e.tabIndex]))
    check(mt.length > 0 && mt.every(([, t]) => t), `${width}px DM の会話の時刻に title (${mt.length} 件、例 ${JSON.stringify(mt[0])})`)
    console.log(`     ${width}px 時刻にキーボードで届くか (tabIndex): ${JSON.stringify([...new Set(mt.map((x) => x[2]))])}`)
    check(errors.length === 0, `${width}px JS エラーなし ${errors.join(' / ')}`)
    await ctx.close()
  }
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
