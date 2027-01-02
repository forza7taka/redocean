// #103 ログイン中の全アカウントの通知をまとめて見る (宛先のアカウント・アカウントごとの未読の数)
// 使い方: BASE_URL=http://127.0.0.1:4173 node e2e/multi-account-notifications.cjs
const { chromium } = require('playwright')
const { BASE, OUT, login, addSecondAccount, audit } = require('./helpers.cjs')
const { ME, SECOND, multi, notifications } = require('./mock-pds.cjs')

const PAUL = { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys', handle: 'why.bsky.team', displayName: 'Paul' }
const JAY = { did: 'did:plc:oky5czdrnfjpqslsw2a5iclo', handle: 'jay.bsky.team', displayName: 'Jay' }
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString()
const base = { cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm', labels: [] }
const follow = (author, rkey, min, isRead = false) => ({
  ...base,
  uri: `at://${author.did}/app.bsky.graph.follow/${rkey}`,
  author,
  reason: 'follow',
  isRead,
  indexedAt: ago(min),
  record: { $type: 'app.bsky.graph.follow', subject: 'did:plc:x', createdAt: ago(min) },
})
// 自分 (bsky.app) 宛て: 10 分前・40 分前、atproto.com 宛て: 5 分前・20 分前
notifications.push(follow(PAUL, '3lmnme1', 10), follow(JAY, '3lmnme2', 40, true))
multi.notifications[SECOND] = [follow(JAY, '3lmnsec1', 5), follow(PAUL, '3lmnsec2', 20)]
// 既読にしたアカウントの未読数を 0 にするかどうか (確認ごとに切り替える)

let failed = 0
const check = (ok, label) => {
  console.log(`${ok ? 'OK ' : 'NG '} ${label}`)
  if (!ok) failed++
}
const seenBy = (caller) => multi.writes.filter((w) => w.caller === caller && w.nsid === 'app.bsky.notification.updateSeen').length

;(async () => {
  const browser = await chromium.launch()

  // ログイン中のアカウントが 1 つなら入口を出さない
  {
    const { page } = await login(browser)
    await page.goto(BASE + '/notification')
    await page.waitForTimeout(2000)
    check(!(await page.getByRole('link', { name: 'すべてのアカウント' }).isVisible()), '1 つだけなら入口を出さない')
    await page.goto(BASE + '/notification/all')
    await page.waitForTimeout(1500)
    check(await page.getByText('ログイン中のアカウントが 2 つ以上のときに使えます').isVisible(), '直接開いても、使えないことを示す')
    await page.context().close()
  }

  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    multi.resetUnreadOnSeen = false
    multi.unread[ME] = 3
    multi.unread[SECOND] = 5
    const { page, errors } = await login(browser, { width, mobile })
    await addSecondAccount(page)
    await page.goto(BASE + '/notification')
    await page.waitForTimeout(2000)
    const entry = page.getByRole('link', { name: 'すべてのアカウント' })
    check(await entry.isVisible(), `${tag}: 通知の画面に「すべてのアカウント」`)
    const secondSeenBefore = seenBy(SECOND)
    await entry.click()
    await page.waitForURL('**/notification/all')
    await page.waitForTimeout(2500)
    const rows = page.locator('article.all-notif')
    const count = await rows.count()
    check(count === 4, `${tag}: 2 つのアカウントの通知をまとめて表示 (${count})`)
    const tos = await page.locator('.all-notif__to').allInnerTexts()
    check(
      JSON.stringify(tos.map((s) => s.trim())) ===
        JSON.stringify(['@atproto.com 宛て', '@bsky.app 宛て', '@atproto.com 宛て', '@bsky.app 宛て']),
      `${tag}: 新しい順に並べ、宛先のアカウントを示す ${tos.join(' / ')}`,
    )
    const accountsText = await page.locator('.all-notif__accounts').innerText()
    check(accountsText.includes('未読 3') && accountsText.includes('未読 5'), `${tag}: アカウントごとの未読の数`)
    check(seenBy(SECOND) === secondSeenBefore, `${tag}: 開いただけでは、ほかのアカウントの通知を既読にしない`)
    await page.screenshot({ path: `${OUT}/multi-notifications-${tag}.png`, fullPage: true })
    const violations = await audit(page)
    check(violations.length === 0, `${tag}: axe 違反 0 件 ${violations.join(' ')}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(!overflow, `${tag}: 横スクロールなし`)

    if (tag === 'pc') {
      // すべて既読にする (二重押し)
      const meBefore = seenBy(ME)
      multi.resetUnreadOnSeen = true
      const btn = page.getByRole('button', { name: 'すべて既読にする' })
      await btn.click()
      await btn.click({ force: true }).catch(() => undefined)
      await page.waitForTimeout(2000)
      check(
        seenBy(SECOND) === secondSeenBefore + 1 && seenBy(ME) === meBefore + 1,
        '「すべて既読にする」で各アカウントを 1 回ずつ既読にする',
      )
      check((await page.locator('.all-notif__accounts').innerText()).includes('未読なし'), '既読にすると未読の数を 0 にする')
      check((await page.locator('article.all-notif--unread').count()) === 0, '既読にすると一覧の未読の色を消す')

      // 片方のアカウントだけ通知の取得に失敗する
      multi.notificationFail.add(SECOND)
      await page.reload()
      await page.waitForTimeout(3000)
      const tos2 = (await page.locator('.all-notif__to').allInnerTexts()).map((s) => s.trim())
      check(tos2.length === 2 && tos2.every((s) => s === '@bsky.app 宛て'), `失敗していないアカウントの通知は出す (${tos2.length})`)
      check(await page.getByText('通知を取得できませんでした').isVisible(), '失敗したアカウントを示す')
      await page.screenshot({ path: `${OUT}/multi-notifications-failed-pc.png`, fullPage: true })
      const v2 = await audit(page)
      check(v2.length === 0, `失敗の表示でも axe 違反 0 件 ${v2.join(' ')}`)
      multi.notificationFail.delete(SECOND)
      await page.getByRole('button', { name: '@atproto.com の通知を再読み込み' }).click()
      await page.waitForTimeout(2500)
      check((await page.locator('article.all-notif').count()) === 4, '再読み込みで、失敗したアカウントの通知も出す')
      check(!(await page.getByText('通知を取得できませんでした').isVisible()), '再読み込みで失敗の表示を消す')

      // 設定でオフにすると入口を出さない
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
        s.features = { ...(s.features || {}), allAccountNotifications: false }
        localStorage.setItem('redocean-settings', JSON.stringify(s))
      })
      await page.goto(BASE + '/notification')
      await page.waitForTimeout(2000)
      check(!(await page.getByRole('link', { name: 'すべてのアカウント' }).isVisible()), '設定でオフにすると入口を出さない')
    }
    check(errors.length === 0, `${tag}: JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  // レビューの指摘の確認: モデレーション・宛先が表示中でない通知・既読の時刻・ログアウト・あとから条件がそろう
  {
    const feed = await (
      await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&limit=30&filter=posts_no_replies')
    ).json()
    // 本文が空の投稿 (画像だけ) は、空の文字がどこにでも当たって確かめられないので使わない
    const [warned, muted] = feed.feed.map((f) => f.post).filter((p) => p.record.text.trim())
    const mention = (post, min) => ({
      ...base,
      uri: post.uri,
      cid: post.cid,
      author: { did: post.author.did, handle: post.author.handle, displayName: post.author.displayName },
      reason: 'mention',
      isRead: false,
      indexedAt: ago(min),
      record: post.record,
    })
    multi.notifications[SECOND] = [follow(JAY, '3lmnsec1', 5), mention(warned, 60), mention(muted, 70)]
    multi.unread[SECOND] = 5
    multi.postPatches[SECOND] = {
      // 警告のラベル (Bluesky のモデレーション) が付いた投稿と、ミュートワード (muteme) を含む投稿
      [warned.uri]: { labels: [{ src: 'did:plc:ar7c4by46qjdydhdevvrndac', uri: warned.uri, val: '!warn', cts: ago(61) }] },
      [muted.uri]: { record: { ...muted.record, text: 'muteme を含む投稿' } },
    }
    const { page, errors } = await login(browser)
    await addSecondAccount(page)
    await page.goto(BASE + '/notification/all')
    await page.waitForTimeout(3000)
    const warnedRow = page.locator('article.all-notif').filter({ has: page.locator('.content-warning') })
    check((await warnedRow.count()) === 1, '警告のラベルが付いた投稿は、本文を隠して警告を出す')
    check(!(await page.getByText(warned.record.text.slice(0, 20), { exact: false }).first().isVisible()), '警告の投稿の本文は表示しない')
    check((await page.getByText('muteme を含む投稿').count()) === 0, 'ミュートワードを含む投稿の通知は出さない')
    const secondRow = page.locator('article.all-notif').filter({ hasText: '@atproto.com 宛て' }).first()
    check(
      await secondRow.getByText('リンクは表示中のアカウント（@bsky.app）で開きます').isVisible(),
      '宛先が表示中でない通知は、表示中のアカウントで開くと示す',
    )
    check(
      (await page.locator('article.all-notif').filter({ hasText: '@bsky.app 宛て' }).locator('.all-notif__open-as').count()) === 0,
      '表示中のアカウント宛ての通知には出さない',
    )
    await page.screenshot({ path: `${OUT}/multi-notifications-review-pc.png`, fullPage: true })
    const violations = await audit(page)
    check(violations.length === 0, `axe 違反 0 件 ${violations.join(' ')}`)

    // 既読の時刻は、アカウントごとに読み込んだ中で一番新しい通知の時刻
    const before = multi.writes.length
    await page.getByRole('button', { name: 'すべて既読にする' }).click()
    await page.waitForTimeout(2000)
    const seen = multi.writes.slice(before).filter((w) => w.nsid === 'app.bsky.notification.updateSeen')
    const secondSeen = seen.find((w) => w.caller === SECOND)?.body.seenAt
    const meSeen = seen.find((w) => w.caller === ME)?.body.seenAt
    check(secondSeen === multi.notifications[SECOND][0].indexedAt, `atproto.com は最新の通知の時刻まで既読にする (${secondSeen})`)
    check(meSeen === notifications[0].indexedAt, `bsky.app は最新の通知の時刻まで既読にする (${meSeen})`)

    // 宛先のアカウントに切り替えて開く
    await secondRow.getByRole('button', { name: '@atproto.com に切り替えて開く' }).click()
    await page.waitForTimeout(2500)
    const active = await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-accounts') || '{}').activeDid)
    check(active === SECOND, '宛先のアカウントに切り替えた')
    check(page.url().includes('/profile/'), `通知の相手のプロフィールを開いた (${page.url()})`)

    // 表示中に戻し、表示中でないアカウントをログアウトすると、その通知を消す
    await page.goto(BASE + '/?redirect=%2Fhome')
    await page.locator('.account-list .v-list-item').filter({ hasText: '@bsky.app' }).click()
    await page.waitForTimeout(1500)
    await page.getByRole('navigation', { name: 'メインメニュー' }).getByRole('link', { name: '通知' }).click()
    await page.waitForTimeout(1500)
    await page.getByRole('link', { name: 'すべてのアカウント' }).click()
    await page.waitForTimeout(2500)
    check(
      (await page.locator('.all-notif__to').filter({ hasText: '@atproto.com' }).count()) > 0,
      'ログアウト前は atproto.com 宛ての通知がある',
    )
    await page.getByRole('navigation', { name: 'メインメニュー' }).getByRole('link', { name: 'アカウント' }).click()
    await page.waitForTimeout(1000)
    await page.getByRole('button', { name: 'atproto.com のメニュー' }).click()
    await page.waitForTimeout(500) // メニューが開く動きが終わるのを待つ
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: 'ログアウト' }).click()
    await page.waitForTimeout(1500)
    await page.goBack()
    await page.waitForTimeout(2000)
    check(page.url().endsWith('/notification/all'), '通知をまとめた画面に戻った')
    check(
      (await page.locator('.all-notif__to').filter({ hasText: '@atproto.com' }).count()) === 0,
      'ログアウトしたアカウントの通知は消える',
    )
    check(await page.getByText('ログイン中のアカウントが 2 つ以上のときに使えます').isVisible(), 'アカウントが 1 つになったことを示す')
    check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  // 機能がオフの状態で開いたあと、オンにしたら読み込む
  {
    multi.postPatches = {}
    const { page, errors } = await login(browser)
    await addSecondAccount(page)
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
      s.features = { ...(s.features || {}), allAccountNotifications: false }
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    })
    await page.goto(BASE + '/notification/all')
    await page.waitForTimeout(2000)
    check(await page.getByText('この機能は設定でオフになっています').isVisible(), 'オフのときは理由を示す')
    await page.getByRole('navigation', { name: 'メインメニュー' }).getByRole('link', { name: '設定' }).click()
    await page.waitForTimeout(1500)
    await page.getByLabel(/ログイン中の全アカウントの通知をまとめて見る/).check()
    await page.waitForTimeout(500)
    await page.goBack()
    await page.waitForTimeout(3000)
    check(page.url().endsWith('/notification/all'), '画面に戻った')
    check((await page.locator('article.all-notif').count()) > 0, 'オンにしたら読み込む')
    check(errors.length === 0, `JS エラーなし ${errors.join(' ')}`)
    await page.context().close()
  }

  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
