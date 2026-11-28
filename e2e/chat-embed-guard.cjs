// DM の埋め込み画像を隠す (#97) の確認 (モック PDS)
// フォローしていない相手からの画像入りの投稿が隠れること・「表示する」で出ること・設定でオフにすると最初から出ること、
// axe と横スクロールを PC / 390px / 320px で確かめる
// 使い方: node e2e/chat-embed-guard.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

const HIDDEN = 'フォローしていない相手からの画像・動画入りの投稿です'

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    await page.goto(BASE + '/messages/r1')
    await page.waitForTimeout(2500)
    check((await page.getByText(HIDDEN).count()) === 1, `${tag} フォローしていない相手の画像入りの埋め込みが隠れる`)
    check((await page.getByText('画像つきの投稿').count()) === 0, `${tag} 隠している間は投稿の本文も出ない`)
    check((await page.getByText('はじめまして').count()) === 1, `${tag} 文字だけのメッセージはそのまま`)
    const v = await audit(page)
    check(v.length === 0, `${tag} axe (隠した状態) ${v.join(', ')}`)
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(sw <= 0, `${tag} 横スクロールなし (隠した状態) ${sw}`)
    await page.screenshot({ path: `${OUT}/chat-embed-guard-${tag}-hidden.png` })

    await page.getByRole('button', { name: '表示する' }).click()
    await page.waitForTimeout(500)
    // 表示すると吹き出しが伸びる。読み込み直後と同じく末尾までスクロールしてから確認する
    // (途中の位置では、入力欄に半分隠れたボタンを axe の target-size が指摘するため)
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('*')) if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight
    })
    await page.waitForTimeout(300)
    check((await page.getByText(HIDDEN).count()) === 0, `${tag} 「表示する」で隠す表示が消える`)
    check((await page.getByText('画像つきの投稿').count()) === 1, `${tag} 「表示する」で投稿が出る`)
    const v2 = await audit(page)
    check(v2.length === 0, `${tag} axe (表示した状態) ${v2.join(', ')}`)
    await page.screenshot({ path: `${OUT}/chat-embed-guard-${tag}-shown.png` })

    // 設定でオフにすると最初から表示する
    await page.goto(BASE + '/settings')
    await page.waitForTimeout(1500)
    const toggle = page.getByRole('checkbox', { name: /フォローしていない相手からの DM の画像・動画を隠す/ })
    check((await toggle.count()) === 1, `${tag} 設定に切り替えがある`)
    await toggle.uncheck()
    await page.goto(BASE + '/messages/r1?off=1')
    await page.waitForTimeout(2500)
    check((await page.getByText(HIDDEN).count()) === 0, `${tag} 設定でオフにすると隠さない`)
    check((await page.getByText('画像つきの投稿').count()) === 1, `${tag} 設定でオフにすると投稿が出る`)
    await page.goto(BASE + '/settings')
    await page.waitForTimeout(1000)
    await page.getByRole('checkbox', { name: /フォローしていない相手からの DM の画像・動画を隠す/ }).check()

    check(errors.length === 0, `${tag} JS エラーなし ${errors.join(' / ')}`)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `NG ${failed} 件` : 'すべて OK')
  process.exit(failed ? 1 : 0)
})()
