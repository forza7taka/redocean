// リスト (#38)・ラベラー (#45)・期限付きミュート (#67)・弱いミュート (#68) の動作確認
// 使い方: BASE_URL=http://127.0.0.1:4173 node e2e/lists-moderation.cjs
const { chromium } = require('playwright')
const { lexicons } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { posted, calls } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? 'OK ' : 'NG '} ${label}`, extra)
}

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })

    // ---- #38 リストの作成 ----
    await page.goto(BASE + '/lists')
    await page.waitForTimeout(2000)
    await page.getByRole('button', { name: 'リストを作成' }).click()
    await page.getByLabel('名前').fill('あ'.repeat(22))
    await page.waitForTimeout(300)
    check(await page.getByText('名前が長すぎます').isVisible(), `${tag} 名前の上限 (64 バイト) を超えると警告`)
    await page.getByLabel('名前').fill('友達')
    await page.getByLabel('説明').fill('テスト用のリスト https://example.com')
    await page.getByText('モデレーションリスト').click()
    await page.screenshot({ path: `${OUT}/lists-${tag}-create-dialog.png` })
    const before = posted.length
    await page.getByRole('button', { name: '保存' }).click()
    await page.waitForTimeout(1500)
    const created = posted.slice(before).find((p) => p.collection === 'app.bsky.graph.list')
    check(Boolean(created), `${tag} list レコードを作成`)
    if (created) {
      let valid = true
      try {
        lexicons.assertValidRecord('app.bsky.graph.list', created.record)
      } catch (e) {
        valid = false
        console.log(e.message)
      }
      check(valid && created.record.purpose === 'app.bsky.graph.defs#modlist', `${tag} list レコードが lexicon の検証を通る`)
    }

    // ---- #38 リストの表示 (公開されているユーザーリスト・モデレーションリスト) ----
    await page.goto(BASE + '/list/bsky.app/3lvpca43j5z26')
    await page.waitForTimeout(3000)
    check(await page.getByRole('tab', { name: 'メンバー' }).isVisible(), `${tag} ユーザーリストに投稿とメンバーのタブ`)
    await page.goto(BASE + '/list/skywatch.blue/3lrty3hyc5u22')
    await page.waitForTimeout(3000)
    await page.getByRole('button', { name: 'リストをミュート' }).click()
    await page.screenshot({ path: `${OUT}/lists-${tag}-mute-confirm.png` })
    await page.getByRole('button', { name: 'OK' }).click()
    await page.waitForTimeout(1000)
    check(
      calls.some((c) => c.nsid === 'app.bsky.graph.muteActorList'),
      `${tag} モデレーションリストをミュート (muteActorList)`,
    )
    const beforeBlock = posted.length
    await page.getByRole('button', { name: 'リストをブロック' }).click()
    await page.getByRole('button', { name: 'OK' }).click()
    await page.waitForTimeout(1000)
    const block = posted.slice(beforeBlock).find((p) => p.collection === 'app.bsky.graph.listblock')
    let blockValid = Boolean(block)
    try {
      if (block) lexicons.assertValidRecord('app.bsky.graph.listblock', block.record)
    } catch {
      blockValid = false
    }
    check(blockValid, `${tag} モデレーションリストをブロック (listblock が lexicon の検証を通る)`)

    // ---- #38 プロフィールからリストに追加 ----
    await page.goto(BASE + '/profile/atproto.com')
    await page.waitForTimeout(2500)
    await page.getByRole('button', { name: 'その他' }).first().click()
    await page.getByText('リストに追加・削除').click()
    await page.waitForTimeout(2000)
    await page.screenshot({ path: `${OUT}/lists-${tag}-add-to-list.png` })
    const beforeItem = posted.length
    await page.getByRole('checkbox', { name: /Community Showcase/ }).click()
    await page.waitForTimeout(1000)
    const item = posted.slice(beforeItem).find((p) => p.collection === 'app.bsky.graph.listitem')
    let itemValid = Boolean(item)
    try {
      if (item) lexicons.assertValidRecord('app.bsky.graph.listitem', item.record)
    } catch {
      itemValid = false
    }
    check(itemValid, `${tag} listitem を作成 (lexicon の検証を通る)`)
    check((await audit(page)).length === 0, `${tag} リストに追加のダイアログで axe の違反なし`)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)

    // ---- #67 期限付きミュート ----
    await page.getByRole('button', { name: 'その他' }).first().click()
    await page.getByText('ミュート', { exact: true }).click()
    await page.getByText('1 日').click()
    await page.screenshot({ path: `${OUT}/mutes-${tag}-duration.png` })
    check((await audit(page)).length === 0, `${tag} ミュート期間のダイアログで axe の違反なし`)
    await page.getByRole('button', { name: 'ミュートする' }).click()
    await page.waitForTimeout(1000)
    check(
      calls.some((c) => c.nsid === 'app.bsky.graph.muteActor'),
      `${tag} ミュート (muteActor)`,
    )
    const expiry = await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-settings')).muteExpiry)
    const entry = Object.values(expiry)[0]?.['did:plc:ewvi7nxzyoun6zhxrhs64oiz']
    const hours = entry ? (Date.parse(entry.until) - Date.now()) / 3600e3 : 0
    check(hours > 23 && hours <= 24, `${tag} 解除予定 (1 日後) を端末に保存`, entry)
    // 期限を過ぎたことにして、再読み込みで解除されるか
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('redocean-settings'))
      for (const k of Object.keys(s.muteExpiry))
        for (const d of Object.keys(s.muteExpiry[k])) s.muteExpiry[k][d].until = '2000-01-01T00:00:00.000Z'
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    })
    const unmutesBefore = calls.filter((c) => c.nsid === 'app.bsky.graph.unmuteActor').length
    await page.reload()
    await page.waitForTimeout(3000)
    check(
      calls.filter((c) => c.nsid === 'app.bsky.graph.unmuteActor').length > unmutesBefore,
      `${tag} 起動時に期限を過ぎたミュートを解除 (unmuteActor)`,
    )
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-settings')).muteExpiry)
    check(
      Object.values(after).every((m) => Object.keys(m).length === 0),
      `${tag} 解除した予定を消す`,
    )

    // ---- #68 弱いミュート ----
    await page.getByRole('button', { name: 'その他' }).first().click()
    await page.getByText('弱いミュート（フィードで隠す）').click()
    await page.waitForTimeout(500)
    const soft = await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-settings')).softMutes)
    check(JSON.stringify(soft).includes('did:plc:ewvi7nxzyoun6zhxrhs64oiz'), `${tag} 弱いミュートを端末に保存`)
    await page.goto(BASE + '/settings/softMutes')
    await page.waitForTimeout(1500)
    check(await page.getByText('@atproto.com').first().isVisible(), `${tag} 弱いミュートの一覧に表示`)
    // ホーム (モックでは bsky.app の投稿) を弱いミュートにすると、フィードから消える
    await page.goto(BASE + '/profile/bsky.app')
    await page.waitForTimeout(2500)
    const profilePosts = await page.locator('article').count()
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('redocean-settings'))
      for (const k of Object.keys(s.softMutes)) s.softMutes[k].push({ did: 'did:plc:z72i7hdynmk6r22z27h6tvur', handle: 'bsky.app' })
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    })
    await page.goto(BASE + '/home')
    await page.waitForTimeout(3000)
    const homePosts = await page.locator('article').count()
    check(profilePosts > 0 && homePosts === 0, `${tag} 弱いミュートの相手の投稿をフィードで隠す`, { profilePosts, homePosts })
    await page.goto(BASE + '/profile/bsky.app')
    await page.waitForTimeout(2500)
    check((await page.locator('article').count()) > 0, `${tag} プロフィールでは隠さない`)

    // ---- #45 ラベラー ----
    await page.goto(BASE + '/labeler/skywatch.blue')
    await page.waitForTimeout(3000)
    await page.getByRole('button', { name: '購読する' }).click()
    await page.waitForTimeout(2000)
    const put = [...calls].reverse().find((c) => c.nsid === 'app.bsky.actor.putPreferences')
    check(
      Boolean(put && JSON.stringify(put.body).includes('did:plc:e4elbtctnfqocyfcml6h2lf7')),
      `${tag} ラベラーを購読 (labelersPref に追加)`,
    )
    check(await page.getByRole('button', { name: '購読をやめる' }).isVisible(), `${tag} 購読後はラベルを設定できる`)
    await page.screenshot({ path: `${OUT}/labeler-${tag}-subscribed.png`, fullPage: true })
    await page.getByRole('button', { name: '購読をやめる' }).click()
    await page.waitForTimeout(2000)
    await page.goto(BASE + '/labeler/moderation.bsky.app')
    await page.waitForTimeout(3000)
    check(
      (await page.getByText('Bluesky 公式のラベラーは外せません。').isVisible()) &&
        (await page.getByRole('button', { name: '購読をやめる' }).count()) === 0,
      `${tag} 公式のラベラーは外せない`,
    )

    check(errors.length === 0, `${tag} JS エラーなし`, errors)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
