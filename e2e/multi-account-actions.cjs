// #177 投稿のメニューから、別のアカウントでいいね・リポストする (表示中のアカウントは切り替えない)
// 使い方: BASE_URL=http://127.0.0.1:4173 node e2e/multi-account-actions.cjs
const { chromium } = require('playwright')
const { lexicons } = require('@atproto/api')
const { BASE, OUT, login, addSecondAccount, audit } = require('./helpers.cjs')
const { ME, SECOND, multi } = require('./mock-pds.cjs')

let failed = 0
const check = (ok, label) => {
  console.log(`${ok ? 'OK ' : 'NG '} ${label}`)
  if (!ok) failed++
}
const activeDid = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('redocean-accounts') || '{}').activeDid)
const writesOf = (caller, nsid, collection) =>
  multi.writes.filter((w) => w.caller === caller && w.nsid === nsid && (!collection || w.body.collection === collection))
const MENU = 'その他の操作'

/** プロフィールの最初の投稿のメニューから、別のアカウントのダイアログを開く */
async function openDialog(page) {
  await page.locator('article').first().getByRole('button', { name: MENU }).click()
  await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '別のアカウントでいいね・リポスト' }).click()
  await page.waitForTimeout(1500)
  return page.getByRole('dialog')
}

;(async () => {
  const browser = await chromium.launch()

  // ログイン中のアカウントが 1 つなら入口を出さない
  {
    const { page } = await login(browser)
    await page.goto(BASE + '/profile/bsky.app')
    await page.waitForTimeout(2500)
    await page.locator('article').first().getByRole('button', { name: MENU }).click()
    await page.waitForTimeout(300)
    check(
      (await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '別のアカウント' }).count()) === 0,
      '1 つだけなら入口を出さない',
    )
    await page.context().close()
  }

  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    await addSecondAccount(page)
    await page.goto(BASE + '/profile/bsky.app')
    await page.waitForTimeout(2500)
    const dialog = await openDialog(page)
    const likeBtn = dialog.getByRole('button', { name: '@atproto.com でいいね' })
    check(await likeBtn.isVisible(), `${tag}: 別のアカウントのいいねのボタン`)
    check(
      await dialog.getByText('表示中のアカウント（@bsky.app）は切り替えません').isVisible(),
      `${tag}: 表示中のアカウントは切り替えないと示す`,
    )
    await page.screenshot({ path: `${OUT}/multi-actions-${tag}.png` })
    const violations = await audit(page)
    check(violations.length === 0, `${tag}: axe 違反 0 件 ${violations.join(' ')}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(!overflow, `${tag}: 横スクロールなし`)

    if (tag === 'pc') {
      // いいね (二重押し) → 取り消し
      const before = writesOf(SECOND, 'com.atproto.repo.createRecord', 'app.bsky.feed.like').length
      multi.delay[SECOND] = 1200
      await likeBtn.click()
      await likeBtn.click({ force: true }).catch(() => undefined)
      await page.waitForTimeout(4000)
      delete multi.delay[SECOND]
      const likes = writesOf(SECOND, 'com.atproto.repo.createRecord', 'app.bsky.feed.like')
      check(likes.length === before + 1, `二重押しでも、いいねは 1 件 (${likes.length - before})`)
      const rec = likes[likes.length - 1]?.body
      check(rec?.repo === SECOND, `いいねは選んだアカウントのリポジトリ (${rec?.repo})`)
      try {
        lexicons.assertValidRecord('app.bsky.feed.like', { $type: 'app.bsky.feed.like', ...rec.record })
        check(true, 'like レコードは lexicon の検証を通る')
      } catch (e) {
        check(false, 'like レコードは lexicon の検証を通る ' + e.message)
      }
      check((await likeBtn.getAttribute('aria-pressed')) === 'true', 'いいね済みを aria-pressed で示す')
      check(writesOf(ME, 'com.atproto.repo.createRecord', 'app.bsky.feed.like').length === 0, '表示中のアカウントではいいねしていない')
      await likeBtn.click()
      await page.waitForTimeout(1500)
      const deletes = writesOf(SECOND, 'com.atproto.repo.deleteRecord', 'app.bsky.feed.like')
      check(deletes.length === 1 && deletes[0].body.repo === SECOND, 'いいねの取り消しも選んだアカウントで行う')
      check((await likeBtn.getAttribute('aria-pressed')) === 'false', '取り消すと aria-pressed が false')

      // リポスト
      const repostBtn = dialog.getByRole('button', { name: '@atproto.com でリポスト' })
      await repostBtn.click()
      await page.waitForTimeout(1500)
      const reposts = writesOf(SECOND, 'com.atproto.repo.createRecord', 'app.bsky.feed.repost')
      check(reposts.length === 1 && reposts[0].body.repo === SECOND, 'リポストを選んだアカウントで行う')
      check((await activeDid(page)) === ME, '操作のあとも表示中は bsky.app のまま')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(500)

      // 開き直しても、AppView の反映待ち (モックは viewer を返さない) で二重に作らない
      const reopened = await openDialog(page)
      const repost2 = reopened.getByRole('button', { name: '@atproto.com でリポスト' })
      check((await repost2.getAttribute('aria-pressed')) === 'true', '開き直しても、操作した結果 (リポスト済み) を示す')
      await repost2.click()
      await page.waitForTimeout(1500)
      check(
        writesOf(SECOND, 'com.atproto.repo.createRecord', 'app.bsky.feed.repost').length === 1,
        '開き直して押すと取り消しになり、二重に作らない',
      )
      check(writesOf(SECOND, 'com.atproto.repo.deleteRecord', 'app.bsky.feed.repost').length === 1, 'リポストを取り消した')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(500)

      // 見えない投稿 (ブロックなど)
      multi.postViewers[SECOND] = { '*': null }
      const d2 = await openDialog(page)
      check(await d2.getByText('このアカウントでは、この投稿を表示できません').isVisible(), '見えない投稿は操作させない')
      check((await d2.getByRole('button', { name: '@atproto.com でいいね' }).count()) === 0, '見えない投稿にはボタンを出さない')
      delete multi.postViewers[SECOND]
      await page.keyboard.press('Escape')
      await page.waitForTimeout(500)

      // セッションが切れている
      multi.expired.add(SECOND)
      const d3 = await openDialog(page)
      check(await d3.getByText('@atproto.com はログインしていません').isVisible(), '失効したアカウントは、ログインし直すよう示す')
      multi.expired.delete(SECOND)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(500)
      // 失効したアカウントはログアウト扱い → 入口が消える (ほかにログイン中のアカウントがない)
      await page.locator('article').first().getByRole('button', { name: MENU }).click()
      await page.waitForTimeout(300)
      check(
        (await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '別のアカウント' }).count()) === 0,
        '失効したあとは入口を出さない',
      )
      await page.keyboard.press('Escape')
    }
    check(errors.length === 0, `${tag}: JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
