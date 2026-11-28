// 「すべて」フィード・検索のタブ・詳細検索・外部サイトからのリンクを PC / スマートフォン幅で確認する
// 使い方: npm run build && npx vite preview --host 127.0.0.1 --port 4173 & node e2e/feeds-plus.cjs
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { posted } = require('./mock-pds.cjs')

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  const check = async (page, tag, name) => {
    const violations = await audit(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    await page.screenshot({ path: `${OUT}/feedsplus-${tag}-${name}.png`, fullPage: false })
    const ok = violations.length === 0 && !overflow
    if (!ok) failed++
    console.log(`${ok ? 'OK ' : 'NG '} ${tag} ${name}`, violations.length ? violations : '', overflow ? 'horizontal-overflow' : '')
  }
  const expect = (cond, label) => {
    if (!cond) failed++
    console.log(`${cond ? 'OK ' : 'NG '} ${label}`)
  }

  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })

    // 詳細検索: 条件から検索語を組み立てる
    await page.goto(BASE + '/search')
    await page.waitForTimeout(1500)
    await page.getByRole('button', { name: '詳細検索' }).click()
    await page.getByLabel('すべて含む語').fill('cat')
    await page.getByLabel('投稿者（ハンドル）').fill('@bsky.app')
    await page.getByLabel('この日から').fill('2026-01-01')
    await page.waitForTimeout(300)
    await check(page, tag, 'search-advanced')
    await page.getByRole('button', { name: 'この条件で検索' }).click()
    await page.waitForURL('**/search?q=*')
    expect(decodeURIComponent(page.url()).replace(/\+/g, ' ').includes('q=cat from:bsky.app since:2026-01-01'), `${tag} 検索語を組み立てる`)

    // ハッシュタグの検索をホームのタブに追加する
    await page.goto(BASE + '/search?q=%23bluesky')
    await page.waitForTimeout(2500)
    await page.getByRole('button', { name: 'ホームのタブに追加' }).click()
    await page.waitForTimeout(300)
    expect((await page.getByRole('button', { name: 'ホームのタブに追加' }).getAttribute('aria-pressed')) === 'true', `${tag} タブに追加`)
    await check(page, tag, 'search-pinned')

    await page.goto(BASE + '/home')
    await page.waitForTimeout(2000)
    await page.getByRole('tab', { name: '#bluesky' }).click()
    await page.waitForTimeout(2500)
    expect((await page.locator('article').count()) > 0, `${tag} 検索のタブに投稿が出る`)
    await check(page, tag, 'home-search-tab')

    // 「すべて」: 保存済みフィード (Following + Discover) をまとめる
    await page.getByRole('tab', { name: 'すべて' }).click()
    await page.waitForTimeout(4000)
    expect((await page.locator('article').count()) > 0, `${tag} 「すべて」に投稿が出る`)
    await check(page, tag, 'home-merged')

    // タブを外す
    await page.getByRole('tab', { name: '#bluesky' }).click()
    await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'ホームのタブから外す' }).click()
    await page.waitForTimeout(500)
    expect((await page.getByRole('tab', { name: '#bluesky' }).count()) === 0, `${tag} タブを外す`)

    // フォロー用リンク: 確認してからフォローする
    await page.goto(BASE + '/intent/follow?handle=atproto.com')
    await page.waitForTimeout(2500)
    await check(page, tag, 'intent-follow')
    const followBtn = page.getByRole('button', { name: 'フォローする' })
    if (await followBtn.count()) {
      const n = posted.length
      await followBtn.click()
      await page.waitForTimeout(800)
      expect(
        posted.slice(n).some((p) => p.collection === 'app.bsky.graph.follow'),
        `${tag} 確認後にフォローする`,
      )
    } else {
      console.log(`--  ${tag} すでにフォロー中のためフォローは確認しない`)
    }
    await page.goto(BASE + '/intent/follow?handle=javascript:alert(1)')
    await page.waitForTimeout(800)
    expect((await page.getByText('リンクに含まれるハンドルが正しくありません').count()) > 0, `${tag} 不正なハンドルを拒否`)
    await check(page, tag, 'intent-invalid')

    // 投稿用リンク: 本文を入れた投稿画面を開く (送信はしない)
    await page.goto(BASE + '/intent/compose?text=' + encodeURIComponent('こんにちは #redocean'))
    await page.waitForURL('**/post?text=*')
    await page.waitForTimeout(800)
    expect((await page.locator('textarea').first().inputValue()) === 'こんにちは #redocean', `${tag} 本文を入れて投稿画面を開く`)
    await check(page, tag, 'intent-compose')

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
