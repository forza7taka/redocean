// タイムラインの読み方 (TODO #39・#64・#65) の確認
// - 既読位置: スクロールで既読位置が保存され、再読み込みで「ここまで読みました」と「前回の続きから」が出る
// - 無限スクロールのオフ: 下までスクロールしても自動で読み込まない
// 使い方: node e2e/feedReading.cjs [--narrow]
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

const sizes = [[1280, false, 'pc'], [390, true, 'sp'], ...(process.argv.includes('--narrow') ? [[320, true, 'sp320']] : [])]

function check(cond, msg) {
  if (!cond) throw new Error(msg)
  console.log('  ok', msg)
}

async function setSettings(page, patch) {
  await page.evaluate((patch) => {
    const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
    s.display = { ...(s.display || {}), ...patch.display }
    s.features = { ...(s.features || {}), ...patch.features }
    localStorage.setItem('redocean-settings', JSON.stringify(s))
  }, patch)
}

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  for (const [width, mobile, tag] of sizes) {
    console.log(tag)
    const { page, errors } = await login(browser, { width, mobile })
    try {
      await setSettings(page, { display: { markLastRead: true, stopAtLastRead: true, keepScrollOnNew: true } })
      await page.goto(BASE + '/home')
      await page.waitForSelector('[data-feed-key]', { timeout: 20000 })
      await page.waitForTimeout(1000)
      // 先頭の投稿を見た → 既読位置が保存される (初回は見た中で最も新しいもの)
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-read-markers') || '{}'))
      const ids = Object.keys(stored.markers || {})
      check(ids.length === 1 && ids[0].endsWith('|timeline:following'), '既読位置が Following に保存される')
      const keys = await page.$$eval('[data-feed-key]', (els) => els.map((e) => e.getAttribute('data-feed-key')))
      check(stored.markers[ids[0]].key === keys[0], '初回は先頭の投稿が既読位置になる')

      // 既読位置を 5 件目に戻して再読み込み → 4 件が未読
      // 5 件目の並び順の日時 (モック PDS の getTimeline と同じ bsky.app の投稿一覧から)
      const feed = (await (await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&limit=20')).json()).feed
      const fifth = feed[4]
      const sortAt = fifth.reason?.indexedAt ?? fifth.post.indexedAt
      await page.evaluate(
        ({ id, key, sortAt }) => {
          const s = JSON.parse(localStorage.getItem('redocean-read-markers'))
          s.markers[id] = { key, sortAt, at: Date.now() }
          localStorage.setItem('redocean-read-markers', JSON.stringify(s))
        },
        { id: ids[0], key: keys[4], sortAt },
      )
      await page.reload()
      await page.waitForSelector('.feed-list__divider', { timeout: 20000 })
      const before = await page.$$eval('.feed-list > [data-feed-key], .feed-list > .feed-list__divider', (els) =>
        els.findIndex((e) => e.classList.contains('feed-list__divider')),
      )
      check(before === 4, `区切りが 5 件目の前にある (${before})`)
      check(await page.getByText('未読 4 件').isVisible(), '未読件数が出る')
      check((await page.getByText('ここから先は既読です').count()) === 1, '既読まで来たので自動読み込みを止める')
      const shotTop = `${OUT}/feedReading-${tag}-top.png`
      await page.screenshot({ path: shotTop })
      const v1 = await audit(page)
      check(v1.length === 0, `axe 違反なし ${v1.join(', ')}`)

      await page.getByRole('button', { name: '前回の続きから' }).click()
      await page.waitForTimeout(500)
      const pos = await page.$eval('.feed-list__divider', (el) => el.getBoundingClientRect().top / window.innerHeight)
      check(pos > 0.3 && pos < 0.95, `前回の続きからで区切りが画面内に来る (${pos.toFixed(2)})`)
      check(await page.evaluate(() => document.activeElement?.classList.contains('feed-list__divider')), '区切りにフォーカスが移る')
      const shotResume = `${OUT}/feedReading-${tag}-resume.png`
      await page.screenshot({ path: shotResume })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      check(!overflow, '横スクロールなし')

      // 無限スクロールのオフ
      await setSettings(page, { display: { markLastRead: false }, features: { infiniteScroll: false } })
      await page.reload()
      await page.waitForSelector('[data-feed-key]', { timeout: 20000 }).catch(() => undefined)
      await page.waitForTimeout(1500)
      const count1 = await page.$$eval('article.post-item', (els) => els.length)
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await page.waitForTimeout(2500)
      const count2 = await page.$$eval('article.post-item', (els) => els.length)
      check(count1 === count2, `自動で読み込まない (${count1} -> ${count2})`)
      await page.getByRole('button', { name: 'さらに読み込む' }).click()
      await page.waitForTimeout(3000)
      const count3 = await page.$$eval('article.post-item', (els) => els.length)
      check(count3 > count2, `ボタンで読み込む (${count2} -> ${count3})`)
      check((await page.getByText('ここまで読みました').count()) === 0, '既読位置をオフにすると区切りは出ない')
      console.log('  shots:', shotTop, shotResume)
    } catch (e) {
      failed++
      console.log('NG', tag, e.message)
    }
    if (errors.length) {
      failed++
      console.log('NG page errors', errors)
    }
  }
  await browser.close()
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
