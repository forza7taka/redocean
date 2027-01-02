// App Store の審査に備えた直し (#291) の確認 (モック PDS)
// - 相手のメッセージを通報できる (自分のメッセージには出ない)。送る内容・失敗・二重押し・直接開いたとき
// - アプリ版では、成人向けの表示をオンにできない (オンのときはオフにできる)。ブラウザ版では切り替えられる
// - 設定を読めなかったときも、成人向けのラベルが付いた投稿を隠す (#292)
// 使い方: node e2e/app-review.cjs (ブラウザ版のビルド)
//         アプリ版は npx vite build --mode ios のあと、dist-ios/ を別のポートで開き、BASE_URL と APP_BUILD=1 を付ける
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { calls } = require('./mock-pds.cjs')

const APP = process.env.APP_BUILD === '1'
let failed = 0
function check(ok, label, detail = '') {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`, ok ? '' : detail)
  if (!ok) failed++
}
const reports = (start) => calls.slice(start).filter((c) => c.nsid === 'com.atproto.moderation.createReport')
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
const row = (page, id) => page.locator(`[data-message-id="${id}"]`)

async function openMenu(page, id) {
  await row(page, id).getByRole('button', { name: 'メッセージのメニュー' }).click()
  await page.locator('.v-overlay--active .v-list').waitFor()
}

async function looks(page, name) {
  const v = await audit(page)
  check(v.length === 0, `${name} axe 違反なし`, v)
  check(!(await overflow(page)), `${name} 横スクロールなし`)
  await page.screenshot({ path: `${OUT}/${APP ? 'app-' : ''}${name}.png` })
}

;(async () => {
  const browser = await chromium.launch()
  const feed = await (await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&limit=1')).json()
  const sample = feed.feed[0].post
  const postUri = sample.uri
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { ctx, page, errors } = await login(browser, { width, mobile })

    // ---- メッセージの通報 ----
    await page.goto(BASE + '/messages/c1')
    await row(page, 'm3').waitFor()
    const ids = await page.evaluate(() => {
      const all = [...document.querySelectorAll('[data-message-id]')]
      const hasMenu = (e) => e.querySelector('button[aria-label="メッセージのメニュー"]')
      const mine = (e) => e.matches('.chat-row--mine') || e.querySelector('.chat-row--mine, .chat-bubble--mine')
      return {
        mine: all.filter((e) => hasMenu(e) && mine(e)).map((e) => e.dataset.messageId)[0],
        theirs: all.filter((e) => hasMenu(e) && !mine(e)).map((e) => e.dataset.messageId)[0],
      }
    })
    await openMenu(page, ids.mine)
    check((await page.getByText('メッセージを通報').count()) === 0, `${tag} 自分のメッセージには通報が出ない`)
    await page.keyboard.press('Escape')
    await page
      .locator('.v-overlay--active .v-list')
      .waitFor({ state: 'detached' })
      .catch(() => {})
    await openMenu(page, ids.theirs)
    await page.waitForTimeout(300)
    await looks(page, `report-menu-${tag}`)
    await page.getByText('メッセージを通報').click()
    await page.getByRole('button', { name: '通報を送信' }).or(page.locator('form button[type=submit]')).first().waitFor()
    await page.waitForTimeout(800)
    check(!/%E3|text|こんにちは/.test(page.url()), `${tag} URL に本文を入れない`, page.url())
    check((await page.locator('.report__message').innerText()).length > 0, `${tag} 通報するメッセージを見せる`)
    const submit = page.locator('form button[type=submit]')
    check(await submit.isDisabled(), `${tag} 理由を選ぶまで送れない`)
    await page.getByRole('radio').first().click()
    await looks(page, `report-message-${tag}`)

    // 失敗したら画面に残り、もう一度送れる
    let fail = true
    await page.route(/com\.atproto\.moderation\.createReport/, (r) =>
      fail
        ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"InternalServerError","message":"mock failure"}' })
        : r.fallback(),
    )
    await submit.click()
    await page.waitForTimeout(1000)
    check(page.url().includes('/reportMessage/') && (await submit.isEnabled()), `${tag} 失敗したら画面に残る`)
    fail = false
    const start = calls.length
    await submit.evaluate((b) => (b.click(), b.click()))
    await page.waitForURL(/\/messages\/c1/, { timeout: 10000 }).catch(() => {})
    const sent = reports(start)
    check(sent.length === 1, `${tag} 二重に押しても 1 件だけ送る`, sent.length)
    const s = sent[0]?.body?.subject ?? {}
    check(
      s.$type === 'chat.bsky.convo.defs#messageRef' && s.messageId === ids.theirs && s.convoId === 'c1' && /^did:/.test(s.did),
      `${tag} 通報の対象がそのメッセージ`,
      sent[0],
    )

    // ---- 成人向けの設定 ----
    await page.goto(BASE + '/settings/moderation')
    const sw = page.getByRole('switch').or(page.locator('.settings-section input[type=checkbox]')).first()
    await sw.waitFor()
    if (APP) {
      check(await sw.isDisabled(), `${tag} アプリ版ではオンにできない`)
      check(await page.locator('#adult-locked a[href^="https://bsky.app/"]').isVisible(), `${tag} bsky.app へ案内する`)
    } else {
      check(await sw.isEnabled(), `${tag} ブラウザ版では切り替えられる`)
      check((await page.locator('#adult-locked').count()) === 0, `${tag} ブラウザ版に案内を出さない`)
    }
    await looks(page, `adult-${tag}`)

    // ウェブの設定でオンにして戻ると、読み直して反映する
    await page.route(/app\.bsky\.actor\.getPreferences/, (r) =>
      r.fulfill({
        contentType: 'application/json',
        // フィードの一覧がないと、SDK が補って保存し、この値がモックに残る
        body: JSON.stringify({
          preferences: [
            { $type: 'app.bsky.actor.defs#adultContentPref', enabled: true },
            { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items: [{ id: 'a1', type: 'timeline', value: 'following', pinned: true }] },
          ],
        }),
      }),
    )
    for (const state of ['hidden', 'visible'])
      await page.evaluate((v) => {
        Object.defineProperty(document, 'visibilityState', { value: v, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      }, state)
    await page.waitForFunction(() => document.querySelector('.settings-section input')?.checked, null, { timeout: 5000 }).catch(() => {})
    check((await sw.isChecked()) && (await sw.isEnabled()), `${tag} ウェブでオンにして戻ると反映され、オフにもできる`)
    check((await page.locator('#adult-locked').count()) === 0, `${tag} オンのときは案内を出さない`)

    // ---- これまでの通報 (投稿・アカウント) ----
    for (const [path, type] of [
      [`/reportUser/${'did:plc:ewvi7nxzyoun6zhxrhs64oiz'}`, 'com.atproto.admin.defs#repoRef'],
      [`/reportPost/${encodeURIComponent(postUri)}`, 'com.atproto.repo.strongRef'],
    ]) {
      const from = calls.length
      await page.goto(BASE + path)
      await page.locator('.report__subject').waitFor()
      await page.getByRole('radio').first().click()
      await submit.click()
      // 直接開いたときは戻り先がないので、ホームへ移る
      await page.waitForURL(/\/home/, { timeout: 10000 }).catch(() => {})
      const r = reports(from)
      check(r.length === 1 && r[0].body.subject.$type === type && /\/home/.test(page.url()), `${tag} ${path.split('/')[1]} を送れる`, r)
    }

    // ---- 設定を読めなかったとき (#292) ----
    const adult = {
      ...sample,
      record: { ...sample.record, text: '成人向けのラベルの投稿' },
      embed: {
        $type: 'app.bsky.embed.images#view',
        images: [{ thumb: 'https://cdn.bsky.app/img/adult-test', fullsize: 'https://cdn.bsky.app/img/adult-test', alt: '' }],
      },
      labels: [{ src: 'did:plc:ar7c4by46qjdydhdevvrndac', uri: postUri, val: 'porn', cts: new Date().toISOString() }],
    }
    const plain = {
      ...sample,
      uri: postUri.replace(/[^/]+$/, '3aaaaaaaaaaa2'),
      record: { ...sample.record, text: 'ラベルのない投稿' },
      labels: [],
    }
    const headers = { 'access-control-allow-origin': '*' }
    await page.route(/app\.bsky\.actor\.getPreferences/, (r) =>
      r.fulfill({
        status: 500,
        contentType: 'application/json',
        headers,
        body: '{"error":"InternalServerError","message":"mock failure"}',
      }),
    )
    await page.route(/app\.bsky\.feed\.getTimeline/, (r) =>
      r.fulfill({ contentType: 'application/json', headers, body: JSON.stringify({ feed: [{ post: adult }, { post: plain }] }) }),
    )
    await page.route(/app\.bsky\.feed\.getPostThread\?/, (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers,
        body: JSON.stringify({ thread: { $type: 'app.bsky.feed.defs#threadViewPost', post: adult, replies: [] } }),
      }),
    )
    await page.goto(BASE + '/home')
    await page.getByText('ラベルのない投稿').first().waitFor()
    check((await page.getByText('成人向けのラベルの投稿').count()) === 0, `${tag} 設定を読めないとき、ホームに成人向けの投稿を出さない`)
    await looks(page, `prefs-failed-home-${tag}`)
    await page.goto(BASE + `/thread/${encodeURIComponent(postUri)}`)
    await page.locator('.content-warning').first().waitFor()
    check((await page.locator('img[src*="adult-test"]').count()) === 0, `${tag} 設定を読めないとき、開いても画像を出さない`)
    await looks(page, `prefs-failed-thread-${tag}`)

    check(!calls.some((c) => c.nsid === 'app.bsky.actor.putPreferences'), `${tag} 設定を勝手に書き換えない`)
    const unexpected = errors.filter((e) => !/mock failure/.test(e))
    check(unexpected.length === 0, `${tag} JS エラーなし`, unexpected)
    await ctx.close()
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
