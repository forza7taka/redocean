// #106 投稿画面でアカウントを選んで投稿する (表示中のアカウントは切り替えない)
// 使い方: BASE_URL=http://127.0.0.1:4173 node e2e/multi-account-compose.cjs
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
const postsBy = (caller) =>
  multi.writes.filter(
    (w) => w.nsid === 'com.atproto.repo.createRecord' && w.body.collection === 'app.bsky.feed.post' && w.caller === caller,
  )

async function chooseAccount(page, handle) {
  await page.getByRole('button', { name: /^投稿するアカウント: / }).click()
  await page
    .locator('.v-overlay--active .v-list-item')
    .filter({ hasText: `@${handle}` })
    .click()
  await page.waitForTimeout(800)
}

async function setup(browser, opts = {}) {
  const r = await login(browser, opts)
  await addSecondAccount(r.page)
  return r
}

;(async () => {
  // 返信先にする bsky.app の投稿 (公開 AppView から)
  const feed = await (
    await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&limit=5&filter=posts_no_replies')
  ).json()
  const targetUri = feed.feed[0].post.uri
  const browser = await chromium.launch()

  // 1. 別のアカウントで投稿する。表示中のアカウントは変わらない
  {
    const { page, errors } = await setup(browser)
    check((await activeDid(page)) === ME, '表示中は bsky.app')
    await page.goto(BASE + '/post')
    await page.waitForTimeout(1500)
    const picker = page.getByRole('button', { name: /^投稿するアカウント: / })
    check(await picker.isVisible(), 'ログイン中が 2 つなら、投稿するアカウントを選べる')
    check((await picker.getAttribute('aria-label')).includes('@bsky.app'), '初めは表示中のアカウント')
    await chooseAccount(page, 'atproto.com')
    const note = page.locator('.compose__as-other')
    check(await note.isVisible(), '別のアカウントで投稿することを画面に示す')
    check(
      (await note.innerText()).includes('@atproto.com') && (await note.innerText()).includes('@bsky.app'),
      '投稿するアカウントと表示中のアカウントの両方を書く',
    )
    check(await page.getByRole('button', { name: '下書き' }).first().isDisabled(), '別のアカウントでは下書きを使わない')
    await page.screenshot({ path: `${OUT}/multi-compose-pc.png`, fullPage: true })
    const violations = await audit(page)
    check(violations.length === 0, `axe 違反 0 件 ${violations.join(' ')}`)
    const before = postsBy(SECOND).length
    await page.getByRole('textbox', { name: '本文' }).fill('別のアカウントから投稿')
    await page.getByRole('button', { name: '投稿する', exact: true }).click()
    await page.waitForTimeout(2000)
    const sent = postsBy(SECOND)
    check(sent.length === before + 1, '選んだアカウントの Agent で投稿した')
    const rec = sent[sent.length - 1]?.body
    check(rec?.repo === SECOND, `repo は選んだアカウント (${rec?.repo})`)
    try {
      lexicons.assertValidRecord('app.bsky.feed.post', { $type: 'app.bsky.feed.post', ...rec.record })
      check(true, 'lexicon の検証を通る')
    } catch (e) {
      check(false, 'lexicon の検証を通る ' + e.message)
    }
    check(
      postsBy(ME).every((w) => w.body.record?.text !== '別のアカウントから投稿'),
      '表示中のアカウントでは投稿していない',
    )
    check((await activeDid(page)) === ME, '投稿後も表示中は bsky.app のまま')
    check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  // 2. 返信先の制限は投稿するアカウントで取り直す
  {
    multi.postViewers[SECOND] = { [targetUri]: { replyDisabled: true } }
    const { page } = await setup(browser, { width: 390, mobile: true })
    await page.goto(BASE + '/reply/' + encodeURIComponent(targetUri))
    await page.waitForTimeout(2500)
    const sendBtn = page.getByRole('button', { name: '返信する', exact: true })
    await page.getByRole('textbox', { name: '本文' }).fill('返信のテスト')
    check(await sendBtn.isEnabled(), '表示中のアカウントでは返信できる')
    await chooseAccount(page, 'atproto.com')
    await page.waitForTimeout(1000)
    check(await page.getByText('このアカウントは、この投稿に返信できません').isVisible(), '選んだアカウントの返信の制限を示す')
    check(await sendBtn.isDisabled(), '返信できないアカウントでは送れない')
    await page.screenshot({ path: `${OUT}/multi-compose-reply-sp.png`, fullPage: true })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(!overflow, '390px で横スクロールなし')
    await chooseAccount(page, 'bsky.app')
    await page.waitForTimeout(1000)
    check(await sendBtn.isEnabled(), '表示中のアカウントに戻すと返信できる')
    multi.postViewers[SECOND] = { [targetUri]: null }
    await chooseAccount(page, 'atproto.com')
    await page.waitForTimeout(1000)
    check(await page.getByText('このアカウントでは、返信・引用先の投稿を表示できません').isVisible(), '見えない投稿 (ブロックなど) は示す')
    check(await sendBtn.isDisabled(), '見えない投稿には送れない')
    delete multi.postViewers[SECOND]
    await page.context().close()
  }

  // 2b. 320px でアカウントの選択を開いた状態
  {
    const { page } = await setup(browser, { width: 320, mobile: true })
    await page.goto(BASE + '/post')
    await page.waitForTimeout(1500)
    await page.getByRole('button', { name: /^投稿するアカウント: / }).click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${OUT}/multi-compose-menu-sp320.png` })
    const violations = await audit(page)
    check(violations.length === 0, `320px: メニューを開いても axe 違反 0 件 ${violations.join(' ')}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(!overflow, '320px で横スクロールなし')
    await page.context().close()
  }

  // 3. 二重押し・送信中に表示中のアカウントを切り替える
  {
    const { page } = await setup(browser)
    await page.goto(BASE + '/post')
    await page.waitForTimeout(1500)
    await chooseAccount(page, 'atproto.com')
    const before = postsBy(SECOND).length
    multi.delay[SECOND] = 1500
    await page.getByRole('textbox', { name: '本文' }).fill('二重押しのテスト')
    const btn = page.getByRole('button', { name: '投稿する', exact: true })
    await btn.click()
    await btn.click({ force: true }).catch(() => undefined)
    await page.keyboard.press('Control+Enter').catch(() => undefined)
    await page.waitForTimeout(6000)
    delete multi.delay[SECOND]
    check(postsBy(SECOND).length === before + 1, `二重押しでも 1 件だけ (${postsBy(SECOND).length - before})`)

    // 表示中のアカウントのまま投稿し、送信中に表示中のアカウントを切り替える
    await page.goto(BASE + '/post?mid=1')
    await page.waitForTimeout(1500)
    const meBefore = postsBy(ME).length
    const secondBefore = postsBy(SECOND).length
    multi.delay[ME] = 2500
    await page.getByRole('textbox', { name: '本文' }).fill('送信中に切り替え')
    await page.getByRole('button', { name: '投稿する', exact: true }).click()
    await page.waitForTimeout(300)
    await page.getByRole('button', { name: 'アカウント', exact: true }).click()
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '@atproto.com' }).click()
    await page.waitForTimeout(8000)
    delete multi.delay[ME]
    check(postsBy(ME).length === meBefore + 1, '送り始めたアカウント (bsky.app) で投稿した')
    check(postsBy(SECOND).length === secondBefore, '切り替えたアカウントでは投稿していない')
    await page.context().close()
  }

  // 4. 選んだアカウントのセッションが切れている
  {
    const { page } = await setup(browser)
    await page.goto(BASE + '/post')
    await page.waitForTimeout(1500)
    multi.expired.add(SECOND)
    await chooseAccount(page, 'atproto.com')
    await page.waitForTimeout(1500)
    check(await page.getByText('選んだアカウントはログインしていません').isVisible(), '失効したら選び直すよう示す')
    await page.getByRole('textbox', { name: '本文' }).fill('失効のテスト')
    check(
      await page.getByRole('button', { name: '投稿する', exact: true }).isDisabled(),
      '失効したアカウントでは送れない (表示中のアカウントに黙って戻さない)',
    )
    await page.getByRole('button', { name: '表示中のアカウントで投稿する' }).click()
    await page.waitForTimeout(800)
    check(await page.getByRole('button', { name: '投稿する', exact: true }).isEnabled(), '表示中のアカウントに戻すと送れる')
    multi.expired.delete(SECOND)
    await page.context().close()
  }

  // 5. アカウントを削除した直後 (投稿画面は画面を離れると作り直されるため、開き直したときの表示を確かめる)
  {
    const { page } = await setup(browser)
    await page.goto(BASE + '/post')
    await page.waitForTimeout(1500)
    await chooseAccount(page, 'atproto.com')
    // 画面を読み直さずにアカウントの画面へ移って削除し、投稿画面に戻る
    await page.getByRole('navigation', { name: 'メインメニュー' }).getByRole('link', { name: 'アカウント' }).click()
    await page.waitForTimeout(1000)
    await page.getByRole('button', { name: 'atproto.com のメニュー' }).click()
    await page.waitForTimeout(500) // メニューが開く動きの途中で押すと、押した位置と離した位置がずれて効かない
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: 'この端末から削除' }).click()
    await page.waitForTimeout(1000)
    await page.goBack()
    await page.waitForTimeout(1500)
    check(
      !(await page.getByRole('button', { name: /^投稿するアカウント: / }).isVisible()),
      '削除したあとは (1 つだけなので) 選ぶ入口を出さない',
    )
    check(!(await page.locator('.compose__as-other').isVisible()), '削除したアカウントで投稿するとは示さない')
    const before = postsBy(ME).length
    await page.getByRole('textbox', { name: '本文' }).fill('削除のあと')
    await page.getByRole('button', { name: '投稿する', exact: true }).click()
    await page.waitForTimeout(2000)
    check(postsBy(ME).length === before + 1, '表示中のアカウントで投稿できる')
    await page.context().close()
  }

  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
