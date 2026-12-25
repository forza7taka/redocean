// #249 本文のハッシュタグのメニュー (このタグの投稿を検索・このタグで投稿・タグをコピー)
// 使い方: npm run build && npx vite preview --host 127.0.0.1 --port 4173 & node e2e/hashtag-menu.cjs
const { chromium } = require('playwright')
const { lexicons } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { posted } = require('./mock-pds.cjs')

let failed = 0
const expect = (cond, label) => {
  if (!cond) failed++
  console.log(`${cond ? 'OK ' : 'NG '} ${label}`)
}
const check = async (page, tag, name) => {
  const violations = await audit(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  await page.screenshot({ path: `${OUT}/hashtag-menu-${tag}-${name}.png`, fullPage: false })
  const ok = violations.length === 0 && !overflow
  if (!ok) failed++
  console.log(`${ok ? 'OK ' : 'NG '} ${tag} ${name}`, violations.length ? violations : '', overflow ? 'horizontal-overflow' : '')
}
async function setFeatures(page, patch) {
  await page.evaluate((patch) => {
    const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
    s.features = { ...(s.features || {}), ...patch }
    localStorage.setItem('redocean-settings', JSON.stringify(s))
  }, patch)
}
const isTag = (f) => f.$type === 'app.bsky.richtext.facet#tag'

;(async () => {
  // ハッシュタグのある公開の投稿 (公開 AppView から)
  let target = null
  for (const actor of ['bsky.app', 'atproto.com', 'jay.bsky.team']) {
    const feed = await (
      await fetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${actor}&limit=100&filter=posts_no_replies`)
    ).json()
    target = (feed.feed ?? []).map((f) => f.post).find((p) => (p.record.facets ?? []).some((f) => f.features.some(isTag)))
    if (target) break
  }
  if (!target) throw new Error('ハッシュタグのある投稿が見つからない')
  const tagValue = target.record.facets.flatMap((f) => f.features).find(isTag).tag
  console.log('target', target.uri, '#' + tagValue)
  const browser = await chromium.launch()

  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { ctx, page, errors } = await login(browser, { width, mobile })
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {})
    const thread = `${BASE}/thread/${encodeURIComponent(target.uri)}`

    // 1. タグはボタンになり、押すとメニューが出る
    await page.goto(thread)
    const button = page
      .locator('.thread-view, main')
      .getByRole('button', { name: `#${tagValue} のメニュー` })
      .first()
    await button.waitFor({ timeout: 10000 })
    await button.scrollIntoViewIfNeeded()
    await button.click()
    const menu = page.locator('.v-overlay__content .v-list').last()
    await menu.waitFor()
    const items = await menu.locator('.v-list-item').allInnerTexts()
    expect(
      ['このタグの投稿を検索', 'このタグで投稿', 'タグをコピー'].every((n) => items.some((i) => i.includes(n))),
      `${tag} メニューに 3 つの項目 (${items.join(' / ')})`,
    )
    await check(page, tag, 'menu')

    // 2. タグをコピー
    await menu.locator('.v-list-item', { hasText: 'タグをコピー' }).click()
    await page.waitForTimeout(500)
    expect((await page.getByText('コピーしました').count()) > 0, `${tag} コピーしたことを知らせる`)
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null)
    expect(clip === null || clip === `#${tagValue}`, `${tag} クリップボードに #タグ (${clip})`)

    // 2b. 二重押しの 2 回目が、メニューの下の投稿 (いいね・投稿者のリンク) に届かない
    await page.goto(thread)
    await button.waitFor({ timeout: 10000 })
    const likes = posted.length
    await button.click()
    await page.locator('.v-overlay__content .v-list-item', { hasText: 'タグをコピー' }).dblclick()
    await page.waitForTimeout(800)
    expect(page.url() === thread && posted.length === likes, `${tag} コピーの二重押しで画面が移らず、書き込みもない`)
    await button.click()
    await page.locator('.v-overlay__content .v-list-item', { hasText: 'このタグで投稿' }).dblclick()
    await page.waitForTimeout(1500)
    expect(new URL(page.url()).pathname === '/post', `${tag} 「このタグで投稿」の二重押しでも投稿画面へ移る (${page.url()})`)
    expect((await page.getByLabel('本文').inputValue()) === `#${tagValue} `, `${tag} 二重押しでも本文は #タグ 1 つ`)

    // 3. このタグの投稿を検索
    await page.goto(thread)
    await button.waitFor({ timeout: 10000 })
    await button.click()
    await page.locator('.v-overlay__content .v-list-item', { hasText: 'このタグの投稿を検索' }).click()
    await page.waitForURL('**/search**')
    expect(new URL(page.url()).searchParams.get('q') === `#${tagValue}`, `${tag} 検索へ移る`)

    // 4. このタグで投稿 → 本文に #タグ が入り、投稿するとタグの facet が付く
    await page.goto(thread)
    await button.waitFor({ timeout: 10000 })
    await button.click()
    await page.locator('.v-overlay__content .v-list-item', { hasText: 'このタグで投稿' }).click()
    await page.waitForURL('**/post**')
    await page.getByLabel('本文').waitFor()
    await page.waitForTimeout(800)
    const value = await page.getByLabel('本文').inputValue()
    expect(value === `#${tagValue} `, `${tag} 本文に #タグ が入る (${JSON.stringify(value)})`)
    await page.getByLabel('本文').press('End')
    await page.getByLabel('本文').pressSequentially('テスト')
    await check(page, tag, 'compose')
    const n = posted.length
    await page.getByRole('button', { name: '投稿する' }).first().click()
    await page.waitForTimeout(1500)
    const rec = posted.slice(n).find((p) => p.collection === 'app.bsky.feed.post')
    expect(rec?.record?.text === `#${tagValue} テスト`, `${tag} 投稿の本文 (${rec?.record?.text})`)
    expect(
      (rec?.record?.facets ?? []).some((f) => f.features.some((x) => isTag(x) && x.tag === tagValue)),
      `${tag} 投稿にタグの facet が付く`,
    )
    try {
      lexicons.assertValidRecord('app.bsky.feed.post', rec.record)
      expect(true, `${tag} レコードが lexicon に合う`)
    } catch (e) {
      expect(false, `${tag} レコードが lexicon に合う: ${e.message}`)
    }

    // 5. 外部のリンク (?tag=) では本文に入らない (タグは履歴の state でだけ受け取る)
    await page.goto(`${BASE}/post?tag=${encodeURIComponent(tagValue)}`)
    await page.getByLabel('本文').waitFor()
    await page.waitForTimeout(500)
    expect((await page.getByLabel('本文').inputValue()) === '', `${tag} 外部のリンク (?tag=) では本文に入れない`)

    // 6. 設定でオフにすると、これまでどおりタグは検索へのリンク。?tag= も無視する
    await setFeatures(page, { hashtagMenu: false })
    await page.goto(thread)
    const link = page.getByRole('link', { name: `#${tagValue}` }).first()
    await link.waitFor({ timeout: 10000 })
    expect((await page.getByRole('button', { name: `#${tagValue} のメニュー` }).count()) === 0, `${tag} オフではメニューのボタンがない`)
    await page.evaluate((t) => history.replaceState({ ...history.state, redoceanComposeTag: t }, ''), tagValue)
    await page.goto(`${BASE}/post`)
    await page.getByLabel('本文').waitFor()
    await page.waitForTimeout(500)
    expect((await page.getByLabel('本文').inputValue()) === '', `${tag} オフでは本文に入れない`)
    await setFeatures(page, { hashtagMenu: true })

    expect(errors.length === 0, `${tag} JS エラーなし ${errors.join(' / ')}`)
    await ctx.close()
  }

  await browser.close()
  console.log(failed ? `NG ${failed} 件` : 'すべて OK')
  process.exit(failed ? 1 : 0)
})()
