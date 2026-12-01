// ホーム・「すべて」タブの絞り込み (#172) の確認: 画像だけ・リンクだけ・たまに投稿する人だけ
// いじわるな場合: 合う投稿がない (自動の読み込みが止まる)・読み込みの失敗・タブごとの状態・機能をオフにしたとき
// 使い方: node e2e/feed-filter.cjs  (BASE_URL でプレビューの URL を指定)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

let failed = 0
function check(ok, label, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'OK ' : 'NG '} ${label}`, detail)
}

async function auditHere(page, label) {
  const violations = await audit(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  check(violations.length === 0 && !overflow, `${label}: axe 0 件・横スクロールなし`, [violations, overflow ? 'overflow' : ''])
}

const filterButton = (page) => page.locator('.home-tabs').getByRole('button', { name: /^絞り込み: / })

async function choose(page, name) {
  await filterButton(page).click()
  await page.waitForTimeout(300)
  await page.locator('.v-overlay--active .v-list-item').filter({ hasText: name }).click()
  await page.waitForTimeout(800)
}

/** 表示中の投稿が、すべて条件に合うか (ページ内の DOM で判定) */
async function everyPost(page, kind) {
  return page.evaluate((k) => {
    const posts = [...document.querySelectorAll('.feed-list > article.post-item')]
    const ok = posts.every((p) => {
      if (k === 'media')
        return Boolean(p.querySelector('img[src*="feed_thumbnail"], img[src*="video.bsky"], video, .post-video, .media-grid'))
      if (k === 'links') return Boolean(p.querySelector('a[href^="http"]'))
      return true
    })
    return { ok, count: posts.length }
  }, kind)
}

;(async () => {
  const browser = await chromium.launch()

  {
    const { page, errors } = await login(browser, { width: 1280 })
    let timelineCalls = 0
    page.on('request', (r) => {
      if (r.url().includes('app.bsky.feed.getTimeline')) timelineCalls++
    })
    await page.waitForTimeout(1500)
    check((await filterButton(page).count()) === 1, 'PC: ホームに絞り込みのボタンがある')
    const allCount = await page.locator('.feed-list > article.post-item').count()

    await filterButton(page).click()
    await page.waitForTimeout(300)
    await auditHere(page, 'PC: 絞り込みのメニュー')
    const radios = page.locator('.v-overlay--active [role="menuitemradio"]')
    check((await radios.count()) === 4, 'PC: 絞り込みの項目は menuitemradio')
    check(
      (await page.locator('.v-overlay--active [role="menuitemradio"][aria-checked="true"]').innerText()).includes('すべての投稿'),
      'PC: 選んでいる項目は aria-checked',
    )
    await page.screenshot({ path: `${OUT}/feed-filter-pc-menu.png` })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)

    // 画像・動画だけ
    await choose(page, '画像・動画だけ')
    await page.waitForTimeout(1500)
    check(await page.getByText('画像・動画のある投稿だけを表示しています').isVisible(), 'PC: 絞り込み中の表示')
    check(
      (await filterButton(page).getAttribute('aria-label')) === '絞り込み: 画像・動画だけ',
      'PC: ボタンの名前に絞り込みの状態',
      await filterButton(page).getAttribute('aria-label'),
    )
    let res = await everyPost(page, 'media')
    check(res.ok && res.count > 0, 'PC: 画像・動画のある投稿だけ', [res, allCount])
    await auditHere(page, 'PC: 画像だけ')
    await page.screenshot({ path: `${OUT}/feed-filter-pc-media.png` })

    // リンクだけ
    await choose(page, 'リンクだけ')
    await page.waitForTimeout(2500)
    res = await everyPost(page, 'links')
    check(res.ok, 'PC: リンクのある投稿だけ', res)

    // たまに投稿する人だけ: Following (モックでは bsky.app だけ) は合う投稿がない → 自動の読み込みを止める
    timelineCalls = 0
    await choose(page, 'たまに投稿する人だけ')
    await page.waitForTimeout(12000)
    const paused = await page.getByText('絞り込みに合う投稿が続けて見つからないため、自動の読み込みを止めました').isVisible()
    check(paused, 'PC: 合う投稿がないと自動の読み込みを止める', timelineCalls)
    check(timelineCalls <= 4, 'PC: 取得し続けない (3 回ほどで止まる)', timelineCalls)
    const before = timelineCalls
    await page.waitForTimeout(3000)
    check(timelineCalls === before, 'PC: 止めたあとは取得しない', [before, timelineCalls])
    // ボタンで続きを読む
    await page.getByRole('button', { name: 'さらに読み込む' }).click()
    await page.waitForTimeout(6000)
    check(timelineCalls > before, 'PC: 「さらに読み込む」でまた読み込む', [before, timelineCalls])
    await auditHere(page, 'PC: たまに投稿する人だけ (合う投稿なし)')
    await page.screenshot({ path: `${OUT}/feed-filter-pc-quiet-empty.png` })

    // 「すべて」タブは別の状態 (すべての投稿から)。たまに投稿する人を選ぶと、多くの人の投稿が残る
    await page.getByRole('tab', { name: 'すべて' }).click()
    await page.waitForTimeout(3000)
    check(
      (await filterButton(page).getAttribute('aria-label')) === '絞り込み: すべての投稿',
      'PC: タブごとに絞り込みを覚える (別のタブは「すべて」)',
    )
    await choose(page, 'たまに投稿する人だけ')
    await page.waitForTimeout(2000)
    const authors = await page.evaluate(() => {
      const counts = {}
      for (const p of document.querySelectorAll('.feed-list > article.post-item')) {
        const repost = p.querySelector('.post-item__reason a, .post-reason a')
        const a = repost ? repost.getAttribute('href') : p.querySelector('a[href^="/profile/"]')?.getAttribute('href')
        if (a) counts[a] = (counts[a] || 0) + 1
      }
      return counts
    })
    const values = Object.values(authors)
    check(values.length > 0, 'PC: 「すべて」タブで、たまに投稿する人の投稿が残る', authors)
    await auditHere(page, 'PC: 「すべて」タブでたまに投稿する人だけ')
    await page.screenshot({ path: `${OUT}/feed-filter-pc-quiet.png` })

    // Following に戻ると、Following の絞り込みが残っている
    await page.getByRole('tab', { name: 'Following' }).click()
    await page.waitForTimeout(800)
    check((await filterButton(page).getAttribute('aria-label')) === '絞り込み: たまに投稿する人だけ', 'PC: 戻ると前の絞り込みのまま')
    // 解除
    await page.getByRole('button', { name: '解除' }).click()
    await page.waitForTimeout(1000)
    check((await page.locator('.feed-list > article.post-item').count()) >= allCount, 'PC: 解除するとすべて表示')

    // 機能をオフにすると、ボタンが消えて絞り込みも効かない
    await choose(page, '画像・動画だけ')
    await page.goto(BASE + '/settings')
    await page.waitForTimeout(1500)
    await page.getByLabel('ホーム・「すべて」タブの絞り込み（画像だけ・リンクだけ・たまに投稿する人だけ）').uncheck()
    await page.goto(BASE + '/home')
    await page.waitForTimeout(2000)
    check((await filterButton(page).count()) === 0, 'PC: オフにするとボタンが消える')
    check((await page.locator('.home-filter').count()) === 0, 'PC: オフにすると絞り込み中の表示も消える')
    check(errors.length === 0, 'PC: ページのエラーなし', errors)
  }

  // 既読位置 (markLastRead) と絞り込み: 絞り込み中にスクロールしても既読の位置を進めない (レビューの指摘 1)
  {
    const { page, errors } = await login(browser, { width: 1280 })
    // 既読の位置がない状態から始め、絞り込みを選ぶまでタイムラインを返さない
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
      s.display = { ...(s.display || {}), markLastRead: true }
      localStorage.setItem('redocean-settings', JSON.stringify(s))
      localStorage.removeItem('redocean-read-markers')
    })
    let release
    const gate = new Promise((r) => (release = r))
    await page.route('https://mock.pds.test/xrpc/app.bsky.feed.getTimeline**', async (route) => {
      await gate
      return route.fallback()
    })
    await page.reload()
    await page.waitForTimeout(1500)
    const markers = () => page.evaluate(() => localStorage.getItem('redocean-read-markers'))
    const before = await markers()
    await choose(page, '画像・動画だけ')
    release()
    await page.waitForTimeout(3000)
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 1500)
      await page.waitForTimeout(500)
    }
    await page.waitForTimeout(1500)
    const after = await markers()
    check(!(after ?? '').includes('timeline:following'), '既読: 絞り込み中のスクロールでは既読の位置を進めない', [before, after])
    // 解除すると、また既読の位置を進める
    await page.getByRole('button', { name: '解除' }).click()
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(1000)
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, 800)
      await page.waitForTimeout(500)
    }
    await page.waitForTimeout(1500)
    check(((await markers()) ?? '').includes('timeline:following'), '既読: 解除すると既読の位置を進める', await markers())
    check(errors.length === 0, '既読: ページのエラーなし', errors)
  }

  // 無限スクロールがオフ: ボタンで読み込むだけなので、止める表示は出さない (レビューの指摘 8)
  {
    const { page, errors } = await login(browser, { width: 1280 })
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
      s.features = { ...(s.features || {}), infiniteScroll: false }
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    })
    await page.reload()
    await page.waitForTimeout(3000)
    await choose(page, 'たまに投稿する人だけ')
    for (let i = 0; i < 4; i++) {
      await page.locator('.infinite-loader').getByRole('button', { name: 'さらに読み込む' }).click()
      await page.waitForTimeout(2500)
    }
    check(
      (await page.getByText('絞り込みに合う投稿が続けて見つからないため、自動の読み込みを止めました').count()) === 0,
      '無限スクロールがオフ: 止めた表示は出さない',
    )
    check(errors.length === 0, '無限スクロールがオフ: ページのエラーなし', errors)
  }

  // 読み込みの失敗: 絞り込み中でも再読み込みのボタンが出る
  {
    const { page, errors } = await login(browser, { width: 1280 })
    await choose(page, '画像・動画だけ')
    await page.route('https://mock.pds.test/xrpc/app.bsky.feed.getTimeline**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"InternalServerError"}' }),
    )
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(3000)
    check(
      await page.locator('.infinite-loader').getByRole('button', { name: '再読み込み' }).isVisible(),
      '失敗: 絞り込み中でも再読み込みのボタン',
    )
    check(errors.length === 0, '失敗: ページのエラーなし', errors)
  }

  for (const width of [390, 320]) {
    const { page, errors } = await login(browser, { width, mobile: true })
    await page.waitForTimeout(1000)
    await auditHere(page, `${width}px: ホーム`)
    await filterButton(page).click()
    await page.waitForTimeout(300)
    await auditHere(page, `${width}px: 絞り込みのメニュー`)
    await page.screenshot({ path: `${OUT}/feed-filter-sp${width}-menu.png` })
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '画像・動画だけ' }).click()
    await page.waitForTimeout(2000)
    await auditHere(page, `${width}px: 画像だけ`)
    await page.screenshot({ path: `${OUT}/feed-filter-sp${width}-media.png` })
    await page.getByRole('tab', { name: 'すべて' }).click()
    await page.waitForTimeout(2500)
    await choose(page, 'たまに投稿する人だけ')
    await page.waitForTimeout(1500)
    await auditHere(page, `${width}px: 「すべて」でたまに投稿する人だけ`)
    await page.screenshot({ path: `${OUT}/feed-filter-sp${width}-quiet.png` })
    check(errors.length === 0, `${width}px: ページのエラーなし`, errors)
  }

  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
