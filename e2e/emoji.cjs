// 「:」で開く絵文字の入力補助 (#73) の確認 (モック PDS)
// 投稿画面と DM で、候補の表示・キーボードとクリックでの選択・Esc・URL の「https:」で開かないこと・
// 日本語入力の変換中に開かないこと・axe (一覧を開いた状態)・横スクロールを PC / 390px / 320px で確かめる
// 使い方: node e2e/emoji.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

const listbox = (page) => page.getByRole('listbox', { name: '絵文字の候補' })

/** 入力欄を空にしてから文字を打つ */
async function retype(page, box, text) {
  await box.fill('')
  await box.focus()
  await page.keyboard.type(text)
  await page.waitForTimeout(300)
}

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    const chunks = []
    page.on('request', (r) => {
      if (/\/assets\/(compact|github)-/.test(r.url())) chunks.push(r.url())
    })

    // ---- 投稿画面 ----
    await page.goto(BASE + '/post')
    await page.waitForTimeout(1500)
    const box = page.getByRole('textbox', { name: '本文', exact: true })
    check(chunks.length === 0, `${tag} 「:」を打つまで絵文字のデータを読み込まない`)

    await retype(page, box, 'こんにちは :smile')
    await listbox(page)
      .waitFor({ timeout: 5000 })
      .catch(() => undefined)
    check(await listbox(page).isVisible(), `${tag} :smile で候補が出る`)
    check(chunks.length >= 1, `${tag} 「:」を打ったら絵文字のデータを読み込む (${chunks.length} 件)`)
    const options = listbox(page).getByRole('option')
    const n = await options.count()
    check(n > 0 && n <= 8, `${tag} 候補は 8 件まで (${n} 件)`)
    check((await options.first().textContent()).includes('😄'), `${tag} 先頭は 😄`)
    check((await box.getAttribute('aria-autocomplete')) === 'list', `${tag} aria-autocomplete=list`)
    const listId = await listbox(page).getAttribute('id')
    check((await box.getAttribute('aria-controls')) === listId, `${tag} aria-controls が一覧を指す`)
    const first = await box.getAttribute('aria-activedescendant')
    check((await options.first().getAttribute('id')) === first, `${tag} aria-activedescendant が先頭の候補`)
    check((await options.first().getAttribute('aria-selected')) === 'true', `${tag} 先頭が aria-selected`)

    // 一覧の位置: 画面の幅に収まる
    const rect = await listbox(page).boundingBox()
    check(
      rect && rect.x >= 0 && rect.x + rect.width <= width + 1,
      `${tag} 一覧が画面の幅に収まる (${Math.round(rect?.x)}〜${Math.round(rect?.x + rect?.width)})`,
    )
    const violations = await audit(page)
    check(violations.length === 0, `${tag} axe 違反 0 件 (一覧を開いた状態) ${violations.join(', ')}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(!overflow, `${tag} 横スクロールなし`)
    await listbox(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${OUT}/emoji-${tag}-post-smile.png` })

    // 下矢印で 2 番目、Enter で入力
    await page.keyboard.press('ArrowDown')
    const second = await options.nth(1).getAttribute('id')
    check((await box.getAttribute('aria-activedescendant')) === second, `${tag} ↓ で 2 番目の候補へ`)
    const secondText = await options.nth(1).textContent()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    check((await box.inputValue()) === 'こんにちは 😄', `${tag} Enter で「:smile」が 😄 に置き換わる (${await box.inputValue()})`)
    check(!(await listbox(page).isVisible()), `${tag} 選んだら一覧が閉じる`)
    check(!(await box.getAttribute('aria-activedescendant')), `${tag} 閉じたら aria-activedescendant を外す`)
    await page.keyboard.type('!')
    check((await box.inputValue()) === 'こんにちは 😄!', `${tag} カーソルが絵文字の後ろにある`)
    check(secondText.length > 0, `${tag} 2 番目の候補がある (${secondText.trim()})`)

    // Tab でも選べる
    await retype(page, box, ':thumbsup')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(200)
    check((await box.inputValue()) === '👍', `${tag} Tab で選べる (${await box.inputValue()})`)

    // 日本語
    await retype(page, box, ':わら')
    check(await listbox(page).isVisible(), `${tag} :わら で候補が出る`)
    const jaText = await listbox(page).getByRole('option').allTextContents()
    check(
      jaText.some((t) => t.includes('😄') || t.includes('🤣')),
      `${tag} :わら の候補に笑顔がある (${jaText.slice(0, 3).join(' / ')})`,
    )
    await listbox(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${OUT}/emoji-${tag}-post-wara.png` })

    // Esc で閉じる (投稿画面は閉じない)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    check(!(await listbox(page).isVisible()), `${tag} Esc で閉じる`)
    check(page.url().endsWith('/post') && (await box.inputValue()) === ':わら', `${tag} Esc で本文は変わらない`)
    // 続けて打てばまた開く
    await page.keyboard.type('い')
    await page.waitForTimeout(300)
    check(await listbox(page).isVisible(), `${tag} 続けて打つとまた開く`)

    // クリック (タップ) で選ぶ
    await retype(page, box, 'ねこ :cat')
    const catOption = listbox(page).getByRole('option').first()
    const catEmoji = (await catOption.textContent()).match(/\p{Extended_Pictographic}/u)?.[0]
    if (mobile) await catOption.tap()
    else await catOption.click()
    await page.waitForTimeout(200)
    check((await box.inputValue()) === `ねこ ${catEmoji}`, `${tag} クリック / タップで選べる (${await box.inputValue()})`)

    // URL・時刻では開かない
    await retype(page, box, 'https:')
    check(!(await listbox(page).isVisible()), `${tag} 「https:」では開かない`)
    await retype(page, box, 'https://smile.example')
    check(!(await listbox(page).isVisible()), `${tag} URL の途中では開かない`)
    await retype(page, box, '12:30')
    check(!(await listbox(page).isVisible()), `${tag} 「12:30」では開かない`)

    // 日本語入力の変換中は開かない (確定してから開く)
    await box.fill('')
    await box.focus()
    await box.dispatchEvent('compositionstart')
    await page.keyboard.insertText('：わら')
    await page.waitForTimeout(300)
    check(!(await listbox(page).isVisible()), `${tag} 変換中は開かない`)
    await box.dispatchEvent('compositionend')
    await page.waitForTimeout(300)
    check(await listbox(page).isVisible(), `${tag} 確定したら開く (全角の「：」)`)
    await page.keyboard.press('Escape')

    // Ctrl+Enter (送信) は一覧が閉じているときだけ。開いているときは Enter で絵文字を選ぶ
    // ---- 設定でオフ ----
    await page.goto(BASE + '/settings')
    await page.waitForTimeout(1500)
    const toggle = page.getByRole('checkbox', { name: /入力欄で「:」に続けて打つと絵文字の候補を出す/ })
    check((await toggle.count()) === 1, `${tag} 設定に切り替えがある`)
    await toggle.uncheck()
    await page.goto(BASE + '/post?off=1')
    await page.waitForTimeout(1200)
    const box2 = page.getByRole('textbox', { name: '本文', exact: true })
    await retype(page, box2, ':smile')
    check(!(await listbox(page).isVisible()), `${tag} 設定でオフにすると出ない`)
    await page.goto(BASE + '/settings')
    await page.waitForTimeout(1000)
    await page.getByRole('checkbox', { name: /入力欄で「:」に続けて打つと絵文字の候補を出す/ }).check()

    // ---- DM ----
    await page.goto(BASE + '/messages/c1')
    await page.waitForTimeout(2500)
    const dm = page.getByRole('textbox', { name: 'メッセージ' })
    if ((await dm.count()) === 0) {
      check(false, `${tag} DM の入力欄が見つからない`)
    } else {
      await retype(page, dm, 'ok :fire')
      check(await listbox(page).isVisible(), `${tag} DM: :fire で候補が出る`)
      const dmCount = await listbox(page).getByRole('option').count()
      check(dmCount > 0 && dmCount <= 5, `${tag} DM: 候補は 5 件まで (${dmCount} 件)`)
      const r = await listbox(page).boundingBox()
      const dmBox = await dm.boundingBox()
      check(r && dmBox && r.y + r.height <= dmBox.y + 1 && r.y >= 0, `${tag} DM: 一覧は入力欄の上に出て、画面に収まる`)
      check(r && r.x >= 0 && r.x + r.width <= width + 1, `${tag} DM: 一覧が画面の幅に収まる`)
      const v = await audit(page)
      const scrollers = await page.evaluate(() =>
        [...document.querySelectorAll('[id^="v-"]')]
          .filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible')
          .map((e) => `${e.id} ${e.getAttribute('role')} ${e.className} ${e.scrollHeight}/${e.clientHeight}`),
      )
      if (v.length) console.log(scrollers)
      check(v.length === 0, `${tag} DM: axe 違反 0 件 (一覧を開いた状態) ${v.join(', ')}`)
      await page.screenshot({ path: `${OUT}/emoji-${tag}-dm.png` })
      await page.keyboard.press('Enter')
      await page.waitForTimeout(300)
      check((await dm.inputValue()) === 'ok 🔥', `${tag} DM: Enter は送信ではなく絵文字を選ぶ (${await dm.inputValue()})`)
    }

    check(errors.length === 0, `${tag} ページのエラーなし ${errors.join(', ')}`)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
