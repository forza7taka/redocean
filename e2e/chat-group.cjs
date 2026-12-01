// グループチャットのメンバーと設定の管理 (#205) の確認 (モック PDS)
// - メンバーの一覧 (getConvoMembers)。作成者に印を付ける
// - 作成者だけ: メンバーの追加・削除、グループ名の編集、ロックの解除。削除・ロックの解除は確認してから
// - いじわる: 二重押し・作成者でない人・サーバに拒否される (InsufficientRole)・名前の上限ちょうど / 超え・一覧の失敗・上限の人数・320px
// 使い方: node e2e/chat-group.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { calls, chat, ME } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

const ALICE = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'
const PAUL = 'did:plc:vpkhqolt662uhesyj6nxm7ys'
const g1 = chat.convos.find((c) => c.id === 'g1')
const initial = JSON.parse(JSON.stringify(g1))
const reset = () => Object.assign(g1, JSON.parse(JSON.stringify(initial)))
const callsOf = (start, name) => calls.slice(start).filter((c) => c.nsid.endsWith('.' + name))
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)

async function openDialog(page, label) {
  await page.getByRole('button', { name: '会話のメニュー' }).first().click()
  await page.getByText(label, { exact: true }).first().click()
  const dialog = page.getByRole('dialog').last()
  await dialog.waitFor()
  await page.waitForTimeout(800)
  return dialog
}

async function gotoGroup(page) {
  await page.goto(BASE + '/messages/g1')
  await page.waitForTimeout(2500)
}

;(async () => {
  const browser = await chromium.launch()

  for (const [width, tag] of [
    [390, 'sp'],
    [320, 'sp320'],
  ]) {
    reset()
    const { page, errors } = await login(browser, { width, mobile: true })
    await gotoGroup(page)

    // ---- 作成者: 一覧 ----
    let dialog = await openDialog(page, 'メンバーとグループの設定')
    check(await dialog.getByText('作成者', { exact: true }).isVisible(), `${tag} 作成者に印を付ける`)
    check(await dialog.getByRole('link', { name: 'AT Protocol' }).isVisible(), `${tag} メンバーの一覧を出す`)
    check(await dialog.getByRole('button', { name: 'Paul さんをグループから削除' }).isVisible(), `${tag} ほかのメンバーは削除できる`)
    check((await dialog.getByRole('button', { name: /Bluesky さんをグループから削除/ }).count()) === 0, `${tag} 自分は削除の対象に出さない`)
    check(await dialog.getByText('メンバー 3 人（上限 100 人）').isVisible(), `${tag} 人数と上限を出す`)
    let v = await audit(page)
    check(v.length === 0, `${tag} 管理の画面の axe 違反なし ${v.join(', ')}`)
    check(!(await overflow(page)), `${tag} 横スクロールなし`)
    await page.screenshot({ path: `${OUT}/chat-group-${tag}.png` })

    // ---- グループ名: 上限ちょうど / 超え / 保存 ----
    const name = dialog.getByLabel('グループ名')
    const save = dialog.getByRole('button', { name: '名前を保存' })
    await name.fill('あ'.repeat(51))
    await page.waitForTimeout(200)
    check(await save.isDisabled(), `${tag} 51 書記素は保存できない`)
    check(await dialog.getByText('文字数が上限を超えています').isVisible(), `${tag} 上限超えを知らせる`)
    await page.screenshot({ path: `${OUT}/chat-group-name-over-${tag}.png` })
    await name.fill('　')
    await page.waitForTimeout(200)
    check(await save.isDisabled(), `${tag} 空白だけの名前は保存できない`)
    const longName = 'とても長いグループ名'.repeat(5)
    await name.fill(`  ${longName}  `)
    await page.waitForTimeout(200)
    check(await save.isEnabled(), `${tag} 50 書記素ちょうどは保存できる`)
    let start = calls.length
    await save.click()
    await save.click({ force: true }).catch(() => undefined)
    await page.waitForTimeout(1000)
    const edits = callsOf(start, 'editGroup')
    check(edits.length === 1 && edits[0].body.name === longName, `${tag} 前後の空白を除いて 1 回だけ保存する (${edits.length} 回)`)
    check(g1.kind.name === longName, `${tag} サーバに保存された`)

    // ---- 削除: 確認・取り消し・二重押し ----
    await dialog.getByRole('button', { name: 'Paul さんをグループから削除' }).click()
    let confirm = page.getByRole('dialog').last()
    await confirm.waitFor()
    check(await confirm.getByText('もう一度追加しても').isVisible(), `${tag} 削除の前に確認する`)
    // 開くアニメーションの途中は色が薄く、コントラストの検査が誤って違反になるため待つ
    await page.waitForTimeout(600)
    v = await audit(page)
    check(v.length === 0, `${tag} 確認の axe 違反なし ${v.join(', ')}`)
    await page.screenshot({ path: `${OUT}/chat-group-remove-${tag}.png` })
    start = calls.length
    await confirm.getByRole('button', { name: 'キャンセル' }).click()
    await page.waitForTimeout(400)
    check(callsOf(start, 'removeMembers').length === 0, `${tag} キャンセルすると削除しない`)
    chat.delay.removeMembers = 1200
    await dialog.getByRole('button', { name: 'Paul さんをグループから削除' }).click()
    confirm = page.getByRole('dialog').last()
    await confirm.waitFor()
    const del = confirm.getByRole('button', { name: '削除する' })
    await del.click()
    await del.click({ force: true }).catch(() => undefined)
    await page.waitForTimeout(2000)
    chat.delay.removeMembers = 0
    const removes = callsOf(start, 'removeMembers')
    check(removes.length === 1 && removes[0].body.members.join() === PAUL, `${tag} 二重押ししても 1 回だけ削除する (${removes.length} 回)`)
    check((await dialog.getByRole('link', { name: 'Paul' }).count()) === 0, `${tag} 削除した人は一覧から消える`)

    // ---- 追加: 参加済みは選べない・追加する ----
    await dialog.getByRole('button', { name: 'メンバーを追加' }).click()
    await page.waitForTimeout(300)
    dialog = page.getByRole('dialog').last()
    await dialog.getByRole('textbox', { name: 'ユーザーを検索' }).fill('atproto.com')
    await page.waitForTimeout(2500)
    const aliceItem = dialog.getByText('@atproto.com · 参加済み')
    check((await aliceItem.count()) > 0, `${tag} 参加済みの人は選べないと示す`)
    await dialog.getByRole('textbox', { name: 'ユーザーを検索' }).fill('why.bsky.world')
    await page.waitForTimeout(2500)
    const paulItem = dialog.getByText('@why.bsky.world', { exact: true }).first()
    if ((await paulItem.count()) === 0) {
      check(false, `${tag} 検索の結果が出ない (公開 AppView に届かない?)`)
    } else {
      await paulItem.click()
      v = await audit(page)
      check(v.length === 0, `${tag} 追加の画面の axe 違反なし ${v.join(', ')}`)
      check(!(await overflow(page)), `${tag} 追加の画面で横スクロールなし`)
      await page.screenshot({ path: `${OUT}/chat-group-add-${tag}.png` })
      start = calls.length
      await dialog.getByRole('button', { name: '1 人を追加' }).click()
      await page.waitForTimeout(2000)
      const adds = callsOf(start, 'addMembers')
      check(adds.length === 1 && adds[0].body.members.join() === PAUL, `${tag} 選んだ人を追加する`)
      check(await page.getByRole('dialog').last().getByRole('link', { name: 'Why' }).isVisible(), `${tag} 追加した人が一覧に出る`)
    }
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // ---- タイトルが長い名前でも崩れない ----
    check(!(await overflow(page)), `${tag} 長いグループ名でも横スクロールなし`)

    // ---- 上限の人数: 追加できない ----
    g1.kind.memberCount = g1.kind.memberLimit
    await gotoGroup(page)
    dialog = await openDialog(page, 'メンバーとグループの設定')
    check(await dialog.getByRole('button', { name: 'メンバーを追加' }).isDisabled(), `${tag} 上限に達していたら追加できない`)
    await page.keyboard.press('Escape')
    g1.kind.memberCount = g1.members.length

    // ---- ロックの解除: 確認してから ----
    g1.kind.lockStatus = 'locked'
    await gotoGroup(page)
    check(await page.getByText('この会話はロックされているため').isVisible(), `${tag} ロック中は送れない`)
    dialog = await openDialog(page, 'メンバーとグループの設定')
    check(
      await dialog.getByText('ロック中は、グループ名の変更とメンバーの追加はできません').isVisible(),
      `${tag} ロック中にできないことを示す`,
    )
    check(await dialog.getByLabel('グループ名').isDisabled(), `${tag} ロック中は名前を変えられない`)
    check(await dialog.getByRole('button', { name: 'メンバーを追加' }).isDisabled(), `${tag} ロック中は追加できない`)
    await page.screenshot({ path: `${OUT}/chat-group-locked-${tag}.png` })
    await dialog.getByRole('button', { name: 'ロックを解除' }).click()
    confirm = page.getByRole('dialog').last()
    await confirm.waitFor()
    check(await confirm.getByText('メンバーはまたメッセージを送れるように').isVisible(), `${tag} ロックの解除の前に確認する`)
    start = calls.length
    const unlockBtn = confirm.getByRole('button', { name: 'ロックを解除' })
    await unlockBtn.click()
    await unlockBtn.click({ force: true }).catch(() => undefined)
    await page.waitForTimeout(1200)
    check(callsOf(start, 'unlockConvo').length === 1, `${tag} ロックを 1 回だけ解除する`)
    check(g1.kind.lockStatus === 'unlocked', `${tag} 解除された`)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
    check(await page.getByRole('textbox', { name: 'メッセージ' }).isVisible(), `${tag} 解除すると入力欄が戻る`)

    // ---- 完全なロック・モデレーションのロックは解除できない ----
    g1.kind.lockStatus = 'locked-permanently'
    await gotoGroup(page)
    dialog = await openDialog(page, 'メンバーとグループの設定')
    check((await dialog.getByRole('button', { name: 'ロックを解除' }).count()) === 0, `${tag} 完全なロックは解除のボタンを出さない`)
    check(await dialog.getByText('完全にロックされている').isVisible(), `${tag} 完全なロックを知らせる`)
    await page.keyboard.press('Escape')
    g1.kind.lockStatus = 'unlocked'

    // ---- 一覧の読み込みに失敗 → 再読み込み ----
    chat.failNext.getConvoMembers = 1
    await gotoGroup(page)
    dialog = await openDialog(page, 'メンバーとグループの設定')
    check(await dialog.getByText('読み込みに失敗しました').isVisible(), `${tag} 一覧の失敗を知らせる`)
    await dialog.getByRole('button', { name: '再読み込み' }).click()
    await page.waitForTimeout(800)
    check((await dialog.getByText('読み込みに失敗しました').count()) === 0, `${tag} 再読み込みできる`)
    await page.keyboard.press('Escape')

    // ---- 画面では作成者に見えるが、サーバでは作成者でない (InsufficientRole) ----
    g1.ownerDid = ALICE
    await gotoGroup(page)
    dialog = await openDialog(page, 'メンバーとグループの設定')
    await dialog.getByLabel('グループ名').fill('乗っ取り')
    await dialog.getByRole('button', { name: '名前を保存' }).click()
    const denied = await page
      .getByText('この操作はグループの作成者だけができます')
      .first()
      .waitFor({ timeout: 12000 })
      .then(() => true)
      .catch(() => false)
    check(denied, `${tag} サーバに拒否されたら作成者だけと知らせる`)
    check(g1.kind.name !== '乗っ取り', `${tag} 名前は変わらない`)
    await page.keyboard.press('Escape')

    // ---- 作成者でない人: 管理の操作を出さない ----
    const me = g1.members.find((m) => m.did === ME)
    me.kind = { $type: 'chat.bsky.actor.defs#groupConvoMember', role: 'standard' }
    await gotoGroup(page)
    dialog = await openDialog(page, 'メンバー')
    check(await dialog.getByText('作成者だけができます').isVisible(), `${tag} 作成者でない人には説明だけを出す`)
    check((await dialog.getByLabel('グループ名').count()) === 0, `${tag} 作成者でない人は名前を変えられない`)
    check((await dialog.getByRole('button', { name: /グループから削除/ }).count()) === 0, `${tag} 作成者でない人は削除できない`)
    check((await dialog.getByRole('button', { name: 'メンバーを追加' }).count()) === 0, `${tag} 作成者でない人は追加できない`)
    v = await audit(page)
    check(v.length === 0, `${tag} 作成者でない人の画面の axe 違反なし ${v.join(', ')}`)
    await page.screenshot({ path: `${OUT}/chat-group-member-${tag}.png` })
    await page.keyboard.press('Escape')

    check(errors.length === 0, `${tag} JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  // ---- 追加の失敗理由 (lexicon のエラー)・0 人の追加・名前の保存中 ----
  reset()
  {
    g1.members = g1.members.filter((m) => m.did !== PAUL)
    g1.kind.memberCount = g1.members.length
    const { page, errors } = await login(browser, { width: 390, mobile: true })
    await gotoGroup(page)
    const addWhy = async () => {
      const dialog = await openDialog(page, 'メンバーとグループの設定')
      await dialog.getByRole('button', { name: 'メンバーを追加' }).click()
      await page.waitForTimeout(300)
      const d = page.getByRole('dialog').last()
      await d.getByRole('textbox', { name: 'ユーザーを検索' }).fill('why.bsky.world')
      await page.waitForTimeout(2500)
      await d.getByText('@why.bsky.world', { exact: true }).first().click()
      await d.getByRole('button', { name: '1 人を追加' }).click()
      await page.waitForTimeout(1200)
    }
    const toastShown = (text) =>
      page
        .getByText(text)
        .first()
        .waitFor({ timeout: 12000 })
        .then(() => true)
        .catch(() => false)

    chat.failWith.addMembers = 'UserForbidsGroups'
    await addWhy()
    check(await toastShown('Why さんはグループへの招待を受け付けていません'), '1 人の追加の失敗は、その人の名前で理由を知らせる')
    check(!g1.members.some((m) => m.did === PAUL), '失敗したら追加されない')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    chat.emptyAdd = true
    await gotoGroup(page)
    await addWhy()
    check(await toastShown('追加された人はいません'), 'addedMembers が 0 件なら、追加されなかったと知らせる')
    chat.emptyAdd = false
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // 名前の保存中は入力できない (保存後にサーバの名前で上書きされないように)
    chat.delay.editGroup = 1500
    await gotoGroup(page)
    const dialog = await openDialog(page, 'メンバーとグループの設定')
    await dialog.getByLabel('グループ名').fill('保存中のテスト')
    await dialog.getByRole('button', { name: '名前を保存' }).click()
    await page.waitForTimeout(300)
    check(await dialog.getByLabel('グループ名').isDisabled(), '保存中は名前の欄を使えない')
    await page.waitForTimeout(1800)
    chat.delay.editGroup = 0
    check(await dialog.getByLabel('グループ名').isEnabled(), '保存が終わると名前の欄が戻る')
    check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  // ---- PC ----
  reset()
  {
    const { page, errors } = await login(browser, { width: 1280 })
    await gotoGroup(page)
    await openDialog(page, 'メンバーとグループの設定')
    const v = await audit(page)
    check(v.length === 0, `pc 管理の画面の axe 違反なし ${v.join(', ')}`)
    await page.screenshot({ path: `${OUT}/chat-group-pc.png` })
    check(errors.length === 0, `pc JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  await browser.close()
  console.log(failed ? `失敗 ${failed} 件` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
