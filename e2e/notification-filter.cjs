// 通知の種類のタブ (#126): 種類ごとの絞り込み・reasons の送信・速い切り替え・設定でのオフ・axe
// 使い方: node e2e/notification-filter.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, login, audit } = require('./helpers.cjs')
const { notifications } = require('./mock-pds.cjs')

const A = { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', handle: 'atproto.com', displayName: 'AT Protocol' }
const SUBJECT = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3lnotfilter'
const at = new Date().toISOString()
const base = { cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm', author: A, isRead: false, indexedAt: at, labels: [] }
notifications.push(
  {
    ...base,
    uri: `at://${A.did}/app.bsky.graph.follow/3lnf1`,
    reason: 'follow',
    record: { $type: 'app.bsky.graph.follow', subject: 'did:plc:me', createdAt: at },
  },
  {
    ...base,
    uri: `at://${A.did}/app.bsky.feed.like/3lnf2`,
    reason: 'like',
    reasonSubject: SUBJECT,
    record: { $type: 'app.bsky.feed.like', createdAt: at },
  },
  {
    ...base,
    uri: `at://${A.did}/app.bsky.feed.repost/3lnf3`,
    reason: 'repost',
    reasonSubject: SUBJECT,
    record: { $type: 'app.bsky.feed.repost', createdAt: at },
  },
)

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}
const rows = (page) => page.locator('.notification').count()

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile] of [
    [1280, false],
    [320, true],
  ]) {
    const { page, errors } = await login(browser, { width, height: 800, mobile })
    const reasonsSent = []
    let seenCalls = 0
    page.on('request', (r) => {
      if (r.url().includes('app.bsky.notification.updateSeen')) seenCalls++
      if (r.url().includes('app.bsky.notification.listNotifications'))
        reasonsSent.push(new URL(r.url()).searchParams.getAll('reasons').join(','))
    })
    await page.goto(BASE + '/notification')
    await page.getByRole('tab', { name: 'すべて' }).waitFor()
    await page.waitForTimeout(800)
    check((await rows(page)) === 3, `${width}px すべて: 3 件`)

    const seenBefore = seenCalls
    await page.getByRole('tab', { name: 'フォロー' }).click()
    await page.waitForTimeout(800)
    check((await rows(page)) === 1 && reasonsSent.includes('follow'), `${width}px フォロー: 1 件で reasons=follow を送る`)
    check(seenCalls === seenBefore, `${width}px 絞り込みのタブでは既読にしない`)

    await page.getByRole('tab', { name: 'メンション' }).click()
    await page.waitForTimeout(800)
    check((await rows(page)) === 0 && reasonsSent.includes('mention'), `${width}px メンション: 0 件`)

    // 遅い応答の途中で切り替える: 前のタブの結果が混ざらない
    await page.route('**/app.bsky.notification.listNotifications**', async (r) => {
      if (new URL(r.request().url()).searchParams.getAll('reasons').length === 0) await new Promise((res) => setTimeout(res, 2000))
      await r.fallback()
    })
    await page.getByRole('tab', { name: 'すべて' }).click()
    await page.waitForTimeout(200)
    await page.getByRole('tab', { name: 'フォロー' }).click()
    await page.waitForTimeout(3000)
    check((await rows(page)) === 1, `${width}px 遅い「すべて」の途中でフォローに切り替えても、フォローの 1 件だけ`)
    await page.unroute('**/app.bsky.notification.listNotifications**')

    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    check(scroll <= 0, `${width}px 横スクロールなし (${scroll})`)
    const v = await audit(page)
    check(v.length === 0, `${width}px axe 違反 0 ${v.join(' / ')}`)
    await page.screenshot({ path: `e2e/out/notification-filter-${width}.png`, fullPage: false }).catch(() => undefined)

    // 設定でオフ: タブを出さず、すべてを出す
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
      s.features = { ...(s.features || {}), notificationFilter: false }
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    })
    await page.reload()
    await page.waitForTimeout(1500)
    check((await page.getByRole('tab').count()) === 0 && (await rows(page)) === 3, `${width}px 設定でオフ: タブなし・3 件`)
    check(errors.length === 0, `${width}px JS エラーなし ${errors.join(' / ')}`)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
