// DM の返信 (#178) の確認 (モック PDS)
// - 受け取ったメッセージの返信先を吹き出しに引用の形で出す (読み込んだもの・削除されたもの・読み込んでいない古いもの・参加前のもの)
// - 引用を押すと、そのメッセージへ移動する
// - メッセージを選んで返信する (sendMessage の message.replyTo)。入力欄の上に返信先を出し、取り消せる
// - いじわる: 送信の失敗・二重押し・返信先がサーバにない (ReplyTargetNotFound)・長い本文・320px
// 使い方: node e2e/chat-reply.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { lexicons } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { calls, chat } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

const LONG = 'とても長いメッセージです。'.repeat(30)
const sends = (start) => calls.slice(start).filter((c) => c.nsid === 'chat.bsky.convo.sendMessage')
const row = (page, id) => page.locator(`[data-message-id="${id}"]`)

async function openReply(page, id) {
  await row(page, id).getByRole('button', { name: 'メッセージのメニュー' }).click()
  await page
    .getByRole('menuitem', { name: '返信' })
    .or(page.getByText('返信', { exact: true }))
    .first()
    .click()
  await page.waitForTimeout(300)
}

;(async () => {
  // 長い本文のメッセージ (返信先の表示が 320px で崩れないか)
  chat.messages.c1.splice(1, 0, {
    $type: 'chat.bsky.convo.defs#messageView',
    id: 'mlong',
    rev: '2',
    text: LONG,
    sender: { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz' },
    sentAt: new Date(Date.now() - 3300e3).toISOString(),
  })
  const browser = await chromium.launch()

  for (const [width, tag] of [
    [390, 'sp'],
    [320, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile: true })
    await page.goto(BASE + '/messages/c1')
    await page.waitForTimeout(2500)
    const input = page.getByRole('textbox', { name: 'メッセージ' })

    // ---- 返信先の表示 ----
    check(
      await row(page, 'm3')
        .getByRole('button', { name: /返信先: AT Protocol こんにちは！/ })
        .isVisible(),
      `${tag} 返信先 (読み込んだメッセージ) を引用で出す`,
    )
    check(await row(page, 'm4').getByText('削除されたメッセージへの返信').isVisible(), `${tag} 削除されたメッセージへの返信`)
    check(
      await row(page, 'm5')
        .getByRole('button', { name: /ずっと前のメッセージ/ })
        .isVisible(),
      `${tag} 読み込んでいない古いメッセージへの返信も引用で出す`,
    )

    // ---- 引用を押すと移動する ----
    await row(page, 'm3')
      .getByRole('button', { name: /返信先/ })
      .click()
    await page.waitForTimeout(400)
    const focused = await page.evaluate(() => document.activeElement?.closest('[data-message-id]')?.getAttribute('data-message-id'))
    check(focused === 'm1', `${tag} 引用を押すと返信先へ移動してフォーカスする (${focused})`)
    check((await row(page, 'm1').getAttribute('class')).includes('chat-row--highlight'), `${tag} 移動先を目立たせる`)

    await row(page, 'm5')
      .getByRole('button', { name: /返信先/ })
      .click()
    await page.waitForTimeout(400)
    check(
      await page.getByText('返信先のメッセージは見つかりませんでした').first().isVisible(),
      `${tag} 読み込めない返信先は見つからないと知らせる`,
    )

    // ---- 返信する ----
    let start = calls.length
    await openReply(page, 'm2')
    check(await page.getByText('AT Protocol さんに返信').isVisible(), `${tag} 入力欄の上に返信先を出す`)
    const active = await page.evaluate(() => document.activeElement?.tagName)
    check(active === 'TEXTAREA', `${tag} 返信を選ぶと入力欄にフォーカスする (${active})`)
    await input.fill('了解です')
    let v = await audit(page)
    check(v.length === 0, `${tag} 返信中の axe 違反なし ${v.join(', ')}`)
    await page.screenshot({ path: `${OUT}/chat-reply-${tag}.png` })
    await page.getByRole('button', { name: '送信' }).click()
    await page.waitForTimeout(800)
    let s = sends(start)
    check(
      s.length === 1 && s[0].body.message.replyTo?.messageId === 'm2',
      `${tag} replyTo 付きで送る (${JSON.stringify(s.map((x) => x.body.message.replyTo))})`,
    )
    let valid = true
    try {
      lexicons.assertValidXrpcInput('chat.bsky.convo.sendMessage', s[0].body)
    } catch (e) {
      valid = e.message
    }
    check(valid === true, `${tag} 送る内容は lexicon の検証を通る ${valid === true ? '' : valid}`)
    check(!(await page.getByText('AT Protocol さんに返信').isVisible()), `${tag} 送ったら返信先を閉じる`)
    const sentId = (await page.locator('[data-message-id^="n"]').last().getAttribute('data-message-id')) || ''
    check(
      await row(page, sentId)
        .getByRole('button', { name: /返信先: AT Protocol redocean で DM/ })
        .isVisible(),
      `${tag} 送ったメッセージにも返信先を出す`,
    )

    // ---- 取り消し ----
    await openReply(page, 'm1')
    await page.getByRole('button', { name: '返信をやめる' }).click()
    check(!(await page.getByText('AT Protocol さんに返信').isVisible()), `${tag} 返信をやめられる`)
    start = calls.length
    await input.fill('ふつうのメッセージ')
    await input.press('Enter')
    await page.waitForTimeout(800)
    s = sends(start)
    check(s.length === 1 && !s[0].body.message.replyTo, `${tag} やめたあとは replyTo を付けない`)

    // ---- 長い本文への返信 (320px で崩れない) ----
    await openReply(page, 'mlong')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(!overflow, `${tag} 長いメッセージへの返信でも横スクロールなし`)
    const bar = await page.locator('.chat-composer__reply').boundingBox()
    check(bar && bar.height < 80, `${tag} 返信先の表示は 1 行に切る (高さ ${bar && Math.round(bar.height)})`)
    await page.screenshot({ path: `${OUT}/chat-reply-long-${tag}.png` })
    await page.getByRole('button', { name: '返信をやめる' }).click()

    // ---- 送信の失敗: 本文と返信先を残す ----
    chat.failNext.sendMessage = 1
    start = calls.length
    await openReply(page, 'm1')
    await input.fill('失敗するかも')
    await page.getByRole('button', { name: '送信' }).click()
    await page.waitForTimeout(800)
    check((await input.inputValue()) === '失敗するかも', `${tag} 失敗したら本文を残す`)
    check(await page.getByText('AT Protocol さんに返信').isVisible(), `${tag} 失敗したら返信先も残す`)
    await page.getByRole('button', { name: '送信' }).click()
    await page.waitForTimeout(800)
    s = sends(start)
    check(s.length === 2 && s[1].body.message.replyTo?.messageId === 'm1', `${tag} もう一度送ると replyTo 付きで送れる`)

    // ---- 二重押し: 1 回だけ送る ----
    chat.delay.sendMessage = 1500
    start = calls.length
    await openReply(page, 'm1')
    await input.fill('二重押し')
    const send = page.getByRole('button', { name: '送信' })
    await send.click()
    await send.click({ force: true }).catch(() => undefined)
    await input.press('Enter').catch(() => undefined)
    await page.waitForTimeout(2500)
    chat.delay.sendMessage = 0
    s = sends(start)
    check(s.length === 1, `${tag} 二重押ししても 1 回だけ送る (${s.length} 回)`)

    // ---- 返信先がサーバにない (別の端末で消された): ReplyTargetNotFound ----
    const list = chat.messages.c1
    const i = list.findIndex((m) => m.id === 'm1')
    const [m1] = list.splice(i, 1)
    start = calls.length
    await openReply(page, 'm1')
    await input.fill('消えた相手へ')
    await page.getByRole('button', { name: '送信' }).click()
    await page.waitForTimeout(800)
    // トーストは順に出るので、前の失敗のトーストが消えるのを待つ
    const notFound = await page
      .getByText('返信先のメッセージが見つからないため')
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false)
    check(notFound, `${tag} 返信先がないと知らせる`)
    check((await input.inputValue()) === '消えた相手へ', `${tag} 本文は残す`)
    check(!(await page.getByText('AT Protocol さんに返信').isVisible()), `${tag} 返信はやめて、そのまま送り直せる`)
    list.splice(i, 0, m1)
    await input.fill('')

    // ---- 削除済み・システムのメッセージにはメニューがない (返信先に選べない) ----
    check(
      (await row(page, 'md1').getByRole('button', { name: 'メッセージのメニュー' }).count()) === 0,
      `${tag} 削除されたメッセージには返信できない`,
    )

    v = await audit(page)
    check(v.length === 0, `${tag} axe 違反なし ${v.join(', ')}`)
    check(errors.length === 0, `${tag} JS エラーなし ${errors.join(' ')}`)

    // ---- グループ: 参加前のメッセージへの返信 ----
    await page.goto(BASE + '/messages/g1')
    await page.waitForTimeout(2500)
    check(await row(page, 'gm1').getByText('参加する前のメッセージへの返信').isVisible(), `${tag} 参加前のメッセージへの返信`)
    await page.context().close()
  }

  // ---- 返信先が古いページにある: 読み込みの失敗・読み込み中の重なり ----
  {
    chat.older.c1 = [
      {
        $type: 'chat.bsky.convo.defs#messageView',
        id: 'm-old',
        rev: '0',
        text: 'ずっと前のメッセージ',
        sender: { did: 'did:plc:z72i7hdynmk6r22z27h6tvur' },
        sentAt: new Date(Date.now() - 90 * 86400e3).toISOString(),
      },
    ]
    const olderCalls = (start) => calls.slice(start).filter((c) => c.nsid === 'chat.bsky.convo.getMessages' && c.body.cursor)
    const { page, errors } = await login(browser, { width: 390, mobile: true })
    await page.goto(BASE + '/messages/c1')
    await page.waitForTimeout(2500)

    // 失敗したら続けて読まない (エラーは 1 回だけ)
    chat.failNext.getMessages = 5
    let start = calls.length
    await row(page, 'm5')
      .getByRole('button', { name: /返信先/ })
      .click()
    await page.waitForTimeout(1500)
    check(olderCalls(start).length === 1, `古いページの読み込みに失敗したら続けて読まない (${olderCalls(start).length} 回)`)
    chat.failNext.getMessages = 0

    // 読み込めれば、古いページの返信先へ移動する
    start = calls.length
    await row(page, 'm5')
      .getByRole('button', { name: /返信先/ })
      .click()
    await page.waitForTimeout(1500)
    let focused = await page.evaluate(() => document.activeElement?.closest('[data-message-id]')?.getAttribute('data-message-id'))
    check(olderCalls(start).length === 1 && focused === 'm-old', `古いページを読み込んで返信先へ移動する (${focused})`)

    // 「以前のメッセージを読み込む」の途中で引用を押しても、読み込みは 1 回で、移動できる
    await page.reload()
    await page.waitForTimeout(2500)
    chat.delay.getMessages = 1500
    start = calls.length
    await page.getByRole('button', { name: '以前のメッセージを読み込む' }).click()
    await row(page, 'm5')
      .getByRole('button', { name: /返信先/ })
      .click()
    await page.waitForTimeout(2500)
    chat.delay.getMessages = 0
    focused = await page.evaluate(() => document.activeElement?.closest('[data-message-id]')?.getAttribute('data-message-id'))
    check(
      olderCalls(start).length === 1 && focused === 'm-old',
      `読み込み中に押しても重ねて読まずに移動する (${olderCalls(start).length} 回, ${focused})`,
    )
    check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)
    chat.older.c1 = undefined
    await page.context().close()
  }

  await browser.close()
  console.log(failed ? `失敗 ${failed} 件` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
