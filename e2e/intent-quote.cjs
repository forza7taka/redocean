// #237 投稿用リンク /intent/compose?at-uri=at://… で、その投稿を引用した投稿画面を開く
// 使い方: npm run build && npx vite preview --host 127.0.0.1 --port 4173 & node e2e/intent-quote.cjs
const { chromium } = require('playwright')
const { lexicons } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { ME, multi, posted } = require('./mock-pds.cjs')

let failed = 0
const expect = (cond, label) => {
  if (!cond) failed++
  console.log(`${cond ? 'OK ' : 'NG '} ${label}`)
}
const check = async (page, tag, name) => {
  const violations = await audit(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  await page.screenshot({ path: `${OUT}/intent-quote-${tag}-${name}.png`, fullPage: false })
  const ok = violations.length === 0 && !overflow
  if (!ok) failed++
  console.log(`${ok ? 'OK ' : 'NG '} ${tag} ${name}`, violations.length ? violations : '', overflow ? 'horizontal-overflow' : '')
}
const link = (uri, text) => `${BASE}/intent/compose?at-uri=${encodeURIComponent(uri)}${text ? '&text=' + encodeURIComponent(text) : ''}`
const toast = (page, text) => page.getByText(text).count()

;(async () => {
  // 引用する bsky.app の投稿 (公開 AppView から)
  const feed = await (
    await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&limit=5&filter=posts_no_replies')
  ).json()
  const target = feed.feed[0].post
  const browser = await chromium.launch()

  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })

    // 1. 引用の投稿画面を開き、本文も入る。投稿すると引用のレコードになる
    await page.goto(link(target.uri, 'これいいね'))
    await page.waitForURL('**/quoteRepost/**', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(1500)
    expect(decodeURIComponent(page.url()).includes('/quoteRepost/' + target.uri), `${tag} 引用の投稿画面へ移る`)
    expect((await page.locator('textarea').first().inputValue()) === 'これいいね', `${tag} 本文も入る`)
    expect((await page.getByRole('alert').count()) === 0, `${tag} 引用できない旨の表示はない`)
    await check(page, tag, 'quote')
    const n = posted.length
    await page.getByRole('button', { name: '投稿する' }).first().click()
    await page.waitForTimeout(1500)
    const rec = posted.slice(n).find((p) => p.collection === 'app.bsky.feed.post')
    expect(Boolean(rec), `${tag} 投稿した`)
    if (rec) {
      expect(
        rec.record.embed?.$type === 'app.bsky.embed.record' && rec.record.embed.record.uri === target.uri,
        `${tag} 引用の埋め込みになる`,
      )
      expect(rec.record.text === 'これいいね', `${tag} 本文が入る`)
      try {
        lexicons.assertValidRecord('app.bsky.feed.post', rec.record)
        expect(true, `${tag} lexicon の検証`)
      } catch (e) {
        expect(false, `${tag} lexicon の検証: ${e.message}`)
      }
    }

    // 2. 引用が禁止されている投稿: 引用を外して投稿画面を開き、理由を知らせる
    multi.postViewers[ME] = { [target.uri]: { embeddingDisabled: true } }
    await page.goto(link(target.uri, 'テキストだけ'))
    await page.waitForURL('**/post?**', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(800)
    expect(new URL(page.url()).pathname === '/post', `${tag} 引用が禁止なら通常の投稿画面へ`)
    expect((await page.locator('textarea').first().inputValue()) === 'テキストだけ', `${tag} 本文は残す`)
    expect((await toast(page, '投稿者が引用を許可していないため、引用を外しました')) > 0, `${tag} 引用が禁止の理由を知らせる`)
    await check(page, tag, 'quote-disabled')
    delete multi.postViewers[ME]

    // 3. ブロックしている相手の投稿
    multi.postPatches[ME] = { [target.uri]: { author: { ...target.author, viewer: { blockedBy: true } } } }
    await page.goto(link(target.uri))
    await page.waitForURL('**/post**', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(800)
    expect(new URL(page.url()).pathname === '/post', `${tag} ブロックなら通常の投稿画面へ`)
    expect((await toast(page, 'ブロックしているか、ブロックされているため、引用を外しました')) > 0, `${tag} ブロックの理由を知らせる`)
    delete multi.postPatches[ME]

    // 4. 見つからない投稿
    await page.goto(link(`at://${ME}/app.bsky.feed.post/3zzzzzzzzzzzz`))
    await page.waitForURL('**/post**', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(800)
    expect(new URL(page.url()).pathname === '/post', `${tag} 見つからないなら通常の投稿画面へ`)
    expect((await toast(page, '引用する投稿が見つからないため、引用を外しました')) > 0, `${tag} 見つからない理由を知らせる`)

    // 5. 投稿でない at-uri は無視する (知らせずに通常の投稿画面)
    await page.goto(link(`at://${ME}/app.bsky.feed.like/3kabc`, 'ふつう'))
    await page.waitForURL('**/post**', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(800)
    expect(new URL(page.url()).pathname === '/post', `${tag} 投稿でない at-uri は無視する`)
    expect((await page.locator('textarea').first().inputValue()) === 'ふつう', `${tag} 本文は入る`)

    // 6. 確認の通信が失敗したときは「見つからない」ではなく「読み込めなかった」と知らせる
    const fail = (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"InternalServerError"}' })
    await page.route('**/app.bsky.feed.getPosts**', fail)
    await page.goto(link(target.uri, '失敗'))
    await page.waitForURL('**/post**', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(800)
    expect(new URL(page.url()).pathname === '/post', `${tag} 失敗なら通常の投稿画面へ`)
    expect((await page.locator('textarea').first().inputValue()) === '失敗', `${tag} 失敗でも本文は残す`)
    expect(
      (await toast(page, '引用する投稿を読み込めなかったため、引用を外しました。時間をおいてリンクを開き直してください')) > 0,
      `${tag} 読み込めなかったと知らせる`,
    )
    await check(page, tag, 'quote-failed')
    await page.unroute('**/app.bsky.feed.getPosts**', fail)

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
