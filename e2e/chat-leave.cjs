// グループの作成者が抜ける (#156) の確認 (モック PDS)
// 作成者は lexicon の仕様でロックしてからでないと抜けられない (OwnerCannotLeave)。
// 1. 作成者と分かっている場合: 確認の文言でロックされることを知らせ、退出 → 拒否 → ロック → 退出の順に呼ぶ
// 2. 作成者と分からない場合: 拒否されたら黙ってロックせず、作成者向けの確認に替えて、もう一度押されてからロックする
// 使い方: node e2e/chat-leave.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { calls, chat, ME } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

const OWNER_TEXT = 'グループの作成者です'
const g1 = chat.convos.find((c) => c.id === 'g1')

async function openLeave(page) {
  await page.goto(BASE + '/messages/g1')
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '会話のメニュー' }).first().click()
  await page.getByText('会話から退出').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  return dialog
}

;(async () => {
  const browser = await chromium.launch()

  // ---- 1. 作成者と分かっている ----
  {
    const { page, errors } = await login(browser, { width: 390, mobile: true })
    const dialog = await openLeave(page)
    check(await dialog.getByText(OWNER_TEXT).isVisible(), '作成者には、抜けるとロックされることを知らせる')
    check(await dialog.getByText('元に戻せません').isVisible(), '元に戻せないことも知らせる')
    const v = await audit(page)
    check(v.length === 0, `確認の画面の axe 違反なし ${v.join(', ')}`)
    await page.screenshot({ path: `${OUT}/chat-leave-owner-sp.png` })
    const start = calls.length
    await dialog.getByRole('button', { name: '会話から退出' }).click()
    await page.waitForURL('**/messages', { timeout: 10000 }).catch(() => undefined)
    const nsids = calls.slice(start).map((c) => c.nsid.split('.').pop())
    check(nsids.join(',') === 'leaveConvo,lockConvo,leaveConvo', `退出 → 拒否 → ロック → 退出 (${nsids.join(' → ')})`)
    check(page.url().endsWith('/messages'), `退出したら一覧に戻る (${page.url()})`)
    check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  // ---- 2. 作成者と分からない (メンバー情報に役割がない) ----
  {
    g1.kind = { ...g1.kind, lockStatus: 'unlocked' }
    // サーバ側の記録 (ownerDid) では作成者のまま、画面に返すメンバー情報からだけ役割を外す
    const me = g1.members.find((m) => m.did === ME)
    const savedKind = me.kind
    delete me.kind
    const { page, errors } = await login(browser, { width: 320, mobile: true })
    const dialog = await openLeave(page)
    check(!(await dialog.getByText(OWNER_TEXT).isVisible()), '役割が分からないときは、最初は通常の確認')
    const start = calls.length
    await dialog.getByRole('button', { name: '会話から退出' }).click()
    await page.waitForTimeout(1500)
    let nsids = calls.slice(start).map((c) => c.nsid.split('.').pop())
    check(nsids.join(',') === 'leaveConvo', `拒否されても黙ってロックしない (${nsids.join(' → ')})`)
    check(await dialog.getByText(OWNER_TEXT).isVisible(), '作成者向けの確認に替わる')
    await page.screenshot({ path: `${OUT}/chat-leave-owner-sp320.png` })
    await dialog.getByRole('button', { name: '会話から退出' }).click()
    await page.waitForURL('**/messages', { timeout: 10000 }).catch(() => undefined)
    nsids = calls.slice(start).map((c) => c.nsid.split('.').pop())
    check(nsids.join(',') === 'leaveConvo,leaveConvo,lockConvo,leaveConvo', `もう一度押すとロックして退出 (${nsids.join(' → ')})`)
    check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)
    me.kind = savedKind
  }

  await browser.close()
  console.log(failed ? `失敗 ${failed} 件` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
