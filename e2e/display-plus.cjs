// 表示・移動の機能 (#40 ショートカット・#44 返信の折りたたみ・#50 メディアのグリッド・#52 自分用メモ) の確認
// 使い方: node e2e/display-plus.cjs (先に npm run build && npx vite preview)
// PC 1280px・スマートフォン 390px・320px で開き、axe と横スクロールを確認してスクリーンショットを撮る
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

const THREAD = '/thread/' + encodeURIComponent('at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3n2m24be4e223')
const sizes = [
  [1280, false, 'pc'],
  [390, true, 'sp'],
  [320, true, 'sp320'],
]

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  const check = async (page, tag, name) => {
    const violations = await audit(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    const file = `${OUT}/dp-${tag}-${name}.png`
    await page.screenshot({ path: file, fullPage: false })
    const ok = violations.length === 0 && !overflow
    if (!ok) failed++
    console.log(
      `${ok ? 'OK ' : 'NG '} ${tag} ${name} -> ${file}`,
      violations.length ? violations : '',
      overflow ? 'horizontal-overflow' : '',
    )
  }
  const expect = (cond, msg) => {
    if (!cond) failed++
    console.log(`${cond ? 'OK ' : 'NG '} ${msg}`)
  }

  for (const [width, mobile, tag] of sizes) {
    const { page, errors } = await login(browser, { width, mobile })

    // #50 メディアタブのグリッド
    await page.goto(BASE + '/profile/bsky.app')
    await page.waitForTimeout(2500)
    await page.getByRole('tab', { name: 'メディア' }).click()
    await page.waitForTimeout(3000)
    const cells = await page.locator('.media-grid__link').count()
    expect(cells > 0, `${tag} media grid cells: ${cells}`)
    await check(page, tag, 'media-grid')
    await page.getByRole('button', { name: '一覧で表示' }).click()
    await page.waitForTimeout(1500)
    expect((await page.locator('.media-grid').count()) === 0, `${tag} media list view`)
    await page.getByRole('button', { name: 'グリッドで表示' }).click()
    await page.waitForTimeout(500)

    // #52 自分用メモ (自分以外のプロフィール)
    await page.goto(BASE + '/profile/jay.bsky.team')
    await page.waitForTimeout(2500)
    await page.locator('.profile__buttons').getByRole('button', { name: 'その他の操作' }).click()
    await page.getByText('メモを追加').click()
    await page.getByLabel('メモ', { exact: true }).fill('E2E のメモ <b>太字ではない</b>')
    await check(page, tag, 'note-dialog')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await page.waitForTimeout(500)
    expect(await page.getByText('E2E のメモ <b>太字ではない</b>').isVisible(), `${tag} note shown`)
    await page.evaluate(() => window.scrollTo(0, 0))
    await check(page, tag, 'note')
    const synced = await page.evaluate(() => localStorage.getItem('redocean-settings') || '')
    expect(synced.includes('E2E のメモ'), `${tag} note saved locally`)

    // #44 返信の折りたたみ
    await page.goto(BASE + THREAD)
    await page.waitForTimeout(3500)
    const toggle = page.locator('.thread-replies__toggle button').first()
    if (await toggle.count()) {
      expect((await toggle.getAttribute('aria-expanded')) === 'true', `${tag} thread toggle expanded`)
      await toggle.click()
      await page.waitForTimeout(300)
      expect((await toggle.getAttribute('aria-expanded')) === 'false', `${tag} thread toggle collapsed`)
      await toggle.scrollIntoViewIfNeeded()
      await check(page, tag, 'thread-collapsed')
    } else {
      console.log(`--  ${tag} thread has no nested replies to collapse`)
    }

    // #40 キーボードショートカット (PC のみ)
    if (!mobile) {
      await page.goto(BASE + '/home')
      await page.waitForTimeout(3000)
      await page.locator('body').click({ position: { x: 5, y: 300 } })
      await page.keyboard.press('j')
      await page.waitForTimeout(400)
      const first = await page.evaluate(() => document.activeElement?.classList.contains('post-item'))
      expect(first, `${tag} j focuses a post`)
      await page.keyboard.press('j')
      await page.waitForTimeout(400)
      const idx = await page.evaluate(() => [...document.querySelectorAll('#main article.post-item')].indexOf(document.activeElement))
      expect(idx === 1, `${tag} second j moves to post 2 (index ${idx})`)
      await page.keyboard.press('k')
      await page.waitForTimeout(400)
      const idx2 = await page.evaluate(() => [...document.querySelectorAll('#main article.post-item')].indexOf(document.activeElement))
      expect(idx2 === 0, `${tag} k moves back (index ${idx2})`)
      await page.keyboard.press('j')
      await page.waitForTimeout(800)
      await check(page, tag, 'shortcut-focus')
      await page.keyboard.press('k')
      await page.waitForTimeout(400)
      await page.keyboard.press('Shift+?')
      await page.waitForTimeout(500)
      expect(await page.getByRole('dialog').isVisible(), `${tag} ? opens help`)
      await check(page, tag, 'shortcut-help')
      // ダイアログ表示中は j で動かない
      await page.keyboard.press('j')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(400)
      await page.keyboard.press('/')
      await page.waitForTimeout(1500)
      expect(page.url().includes('/search'), `${tag} / opens search`)
      // 入力中は n で投稿画面に移らない
      await page.keyboard.type('n')
      await page.waitForTimeout(500)
      expect(page.url().includes('/search'), `${tag} typing n in search stays`)
    } else {
      // スマートフォン幅でもヘルプが崩れないか (? の代わりに直接開く)
      await page.goto(BASE + '/home')
      await page.waitForTimeout(2500)
      await page.keyboard.press('Shift+?')
      await page.waitForTimeout(500)
      if (await page.getByRole('dialog').isVisible()) await check(page, tag, 'shortcut-help')
    }

    if (errors.length) {
      failed++
      console.log(`NG  ${tag} page errors:`, errors)
    }
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
