// デッキ (マルチカラム) 表示の確認: 列の追加・移動・幅・削除、スマートフォンでのタブ切り替え、axe と横スクロール
// 使い方: node e2e/deck.cjs  (BASE_URL でプレビューの URL を指定)
// 列の中だけがスクロールする画面のため、fullPage ではなく画面の大きさで撮影する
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

const menuItem = (page, name) => page.locator('.v-overlay--active .v-list-item').filter({ hasText: name })

const columnTitles = (page) => page.locator('.deck-column__title').allInnerTexts()

async function addColumn(page, { type, fill }) {
  await page.locator('.deck__toolbar').getByRole('button', { name: '列を追加' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: type }).check()
  if (fill) await dialog.getByRole('textbox', { name: fill[0] }).fill(fill[1])
  await dialog.getByRole('button', { name: '列を追加' }).click()
  await page.waitForTimeout(800)
}

;(async () => {
  const browser = await chromium.launch()

  // PC: 並べて表示
  {
    const { page, errors } = await login(browser, { width: 1280 })
    await page.goto(BASE + '/deck')
    await page.waitForTimeout(2500)
    check((await columnTitles(page)).length === 2, 'PC: 初期は 2 列', await columnTitles(page))
    const navLink = page.getByRole('link', { name: 'デッキ' })
    check((await navLink.count()) > 0, 'PC: メニューに「デッキ」がある')
    const bodyScroll = await page.evaluate(() => {
      const b = document.querySelector('.deck-column__body')
      return b.scrollHeight > b.clientHeight && document.documentElement.scrollHeight <= window.innerHeight + 1
    })
    check(
      bodyScroll,
      'PC: 列の中だけがスクロールする',
      await page.evaluate(() => {
        const b = document.querySelector('.deck-column__body')
        return [b.scrollHeight, b.clientHeight, document.documentElement.scrollHeight, window.innerHeight]
      }),
    )
    await page.screenshot({ path: `${OUT}/deck-pc-initial.png` })

    await page.locator('.deck__toolbar').getByRole('button', { name: '列を追加' }).click()
    await page.getByRole('dialog').getByRole('radio', { name: 'ユーザーの投稿' }).check()
    await page.waitForTimeout(300)
    await auditHere(page, 'PC: 列を追加するダイアログ')
    await page.screenshot({ path: `${OUT}/deck-pc-dialog.png` })
    // 不正なハンドルはエラー
    await page.getByRole('dialog').getByRole('textbox', { name: 'ハンドル' }).fill('not a handle')
    await page.getByRole('dialog').getByRole('button', { name: '列を追加' }).click()
    check(await page.getByText('ハンドルまたは DID の形式ではありません').isVisible(), 'PC: 不正なハンドルはエラー')
    await page.getByRole('dialog').getByRole('textbox', { name: 'ハンドル' }).fill('@bsky.app')
    await page.getByRole('dialog').getByRole('button', { name: '列を追加' }).click()
    await page.waitForTimeout(2500)
    let titles = await columnTitles(page)
    check(titles.length === 3 && titles[2] === '@bsky.app', 'PC: ユーザーの投稿の列を追加', titles)

    await addColumn(page, { type: '投稿の検索', fill: ['検索語', 'bluesky'] })
    titles = await columnTitles(page)
    check(titles.length === 4 && titles[3] === '検索: bluesky', 'PC: 検索の列を追加', titles)

    // 同じ列は追加できない
    await page.locator('.deck__toolbar').getByRole('button', { name: '列を追加' }).click()
    await page.getByRole('dialog').getByRole('radio', { name: '通知' }).check()
    await page.getByRole('dialog').getByRole('button', { name: '列を追加' }).click()
    check(await page.getByText('同じ列がすでにあります').isVisible(), 'PC: 同じ列は追加できない')
    await page.getByRole('dialog').getByRole('button', { name: 'キャンセル' }).click()
    await page.waitForTimeout(400)

    // 列の操作メニュー: 左へ移動・幅・削除
    await page.getByRole('button', { name: '@bsky.app の列の操作' }).click()
    await page.waitForTimeout(1000)
    await auditHere(page, 'PC: 列の操作メニュー')
    await page.screenshot({ path: `${OUT}/deck-pc-menu.png` })
    await menuItem(page, '左へ移動').click()
    await page.waitForTimeout(400)
    titles = await columnTitles(page)
    check(titles[1] === '@bsky.app', 'PC: 列を左へ移動', titles)

    await page.getByRole('button', { name: '@bsky.app の列の操作' }).click()
    await menuItem(page, '幅: 広い').click()
    await page.waitForTimeout(400)
    const width = await page
      .locator('.deck-column')
      .nth(1)
      .evaluate((e) => e.getBoundingClientRect().width)
    check(Math.round(width) === 460, 'PC: 列の幅を広くする', width)

    await page.getByRole('button', { name: '検索: bluesky の列の操作' }).click()
    await menuItem(page, '列を削除').click()
    await page.waitForTimeout(400)
    titles = await columnTitles(page)
    check(titles.length === 3 && !titles.includes('検索: bluesky'), 'PC: 列を削除', titles)

    // 再読み込みしても列が残る (端末に保存)
    await page.reload()
    await page.waitForTimeout(2500)
    titles = await columnTitles(page)
    check(titles.length === 3 && titles[1] === '@bsky.app', 'PC: 再読み込み後も列が残る', titles)
    await auditHere(page, 'PC: デッキ')
    await page.screenshot({ path: `${OUT}/deck-pc-after.png` })

    // 設定でオフにするとメニューから消える
    await page.goto(BASE + '/settings')
    await page.waitForTimeout(1500)
    await page.getByLabel('マルチカラム（デッキ）表示をメニューに表示する').uncheck()
    await page.waitForTimeout(300)
    check((await page.locator('nav').getByRole('link', { name: 'デッキ' }).count()) === 0, 'PC: 設定でオフにするとメニューから消える')
    check(errors.length === 0, 'PC: ページのエラーなし', errors)
  }

  // スマートフォン: 1 列ずつ、タブで切り替える
  for (const width of [390, 320]) {
    const { page, errors } = await login(browser, { width, mobile: true })
    await page.goto(BASE + '/deck')
    await page.waitForTimeout(2500)
    const tabs = page.getByRole('tab')
    check((await tabs.count()) === 2, `${width}px: 列のタブが 2 つ`)
    const visibleCols = () => page.locator('.deck-column:visible').count()
    check((await visibleCols()) === 1, `${width}px: 1 列だけ表示`)
    await auditHere(page, `${width}px: デッキ`)
    await page.screenshot({ path: `${OUT}/deck-sp${width}-initial.png` })

    await tabs.nth(1).click()
    await page.waitForTimeout(1500)
    const title = await page.locator('.deck-column:visible .deck-column__title').innerText()
    check(title === '通知', `${width}px: タブで通知の列に切り替え`, title)
    await page.screenshot({ path: `${OUT}/deck-sp${width}-notifications.png` })

    await page.getByRole('button', { name: '列を追加' }).click()
    await page.getByRole('dialog').getByRole('radio', { name: '投稿の検索' }).check()
    await page.waitForTimeout(300)
    await auditHere(page, `${width}px: 列を追加するダイアログ`)
    await page.screenshot({ path: `${OUT}/deck-sp${width}-dialog.png` })
    await page.getByRole('dialog').getByRole('textbox', { name: '検索語' }).fill('bluesky')
    await page.getByRole('dialog').getByRole('button', { name: '列を追加' }).click()
    await page.waitForTimeout(1500)
    check((await tabs.count()) === 3, `${width}px: 列を追加するとタブが増える`)
    const active = await page.locator('.deck-column:visible .deck-column__title').innerText()
    check(active === '検索: bluesky', `${width}px: 追加した列を表示`, active)

    await page.getByRole('button', { name: '検索: bluesky の列の操作' }).click()
    await page.waitForTimeout(1000)
    check((await menuItem(page, '幅: 広い').count()) === 0, `${width}px: 幅の切り替えは出さない`)
    await auditHere(page, `${width}px: 列の操作メニュー`)
    await page.screenshot({ path: `${OUT}/deck-sp${width}-menu.png` })
    await menuItem(page, '列を削除').click()
    await page.waitForTimeout(500)
    check((await tabs.count()) === 2, `${width}px: 列を削除するとタブが減る`)
    check((await visibleCols()) === 1, `${width}px: 削除後も 1 列表示`)
    check(errors.length === 0, `${width}px: ページのエラーなし`, errors)
  }

  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
