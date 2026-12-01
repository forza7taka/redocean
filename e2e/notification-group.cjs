// 通知のまとめ表示とフォロー中の人だけ (#114):
// 同じ投稿へのいいね 50 件 (ページの境目をまたぐ)・ミュート中の人・タブの切り替え・人の一覧・既読・設定でのオフ・デッキ・axe
// 使い方: node e2e/notification-group.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { notifications } = require('./mock-pds.cjs')

const SUBJECT = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3lnotgroup'
const now = Date.now()
const at = (minutes) => new Date(now - minutes * 60_000).toISOString()
const cid = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const follow = (did) => `at://did:plc:me/app.bsky.graph.follow/${did.slice(-6)}`
/** u0〜u9 はフォロー中、u20 はミュート中 */
const user = (i) => {
  const did = `did:plc:notifgroupuser${String(i).padStart(10, '0')}`
  return {
    did,
    handle: `user${i}.test`,
    displayName: `ユーザー${i}`,
    labels: [],
    viewer: { muted: i === 20, ...(i < 10 ? { following: follow(did) } : {}) },
  }
}
const A = {
  did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz',
  handle: 'atproto.com',
  displayName: 'AT Protocol',
  labels: [],
  viewer: { following: follow('ewvi7nxzyoun6zhxrhs64oiz') },
}
const base = (author, minutes) => ({ cid, author, isRead: false, indexedAt: at(minutes), labels: [] })

// 新しい順: リポスト 2 件 → フォロー → いいね 50 件 (limit 40 なので、いいねは 1 ページ目と 2 ページ目にまたがる)
notifications.push(
  ...[0, 1].map((i) => ({
    ...base(user(i), i),
    uri: `at://${user(i).did}/app.bsky.feed.repost/3lngr${i}`,
    reason: 'repost',
    reasonSubject: SUBJECT,
    record: { $type: 'app.bsky.feed.repost', subject: { uri: SUBJECT, cid }, createdAt: at(i) },
  })),
  {
    ...base(A, 3),
    uri: `at://${A.did}/app.bsky.graph.follow/3lngf`,
    reason: 'follow',
    record: { $type: 'app.bsky.graph.follow', subject: 'did:plc:me', createdAt: at(3) },
  },
  ...Array.from({ length: 50 }, (_, i) => ({
    ...base(user(i), 10 + i),
    uri: `at://${user(i).did}/app.bsky.feed.like/3lngl${i}`,
    reason: 'like',
    reasonSubject: SUBJECT,
    record: { $type: 'app.bsky.feed.like', subject: { uri: SUBJECT, cid }, createdAt: at(10 + i) },
  })),
)

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}
const rows = (page) => page.locator('.notification').count()
const text = (page) => page.locator('.page').innerText()
/** 一覧を最後まで読む (無限スクロール) */
async function loadAll(page) {
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(500)
  }
}

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile] of [
    [1280, false],
    [390, true],
    [320, true],
  ]) {
    const { page, errors } = await login(browser, { width, height: 800, mobile })
    const cursors = []
    let seenCalls = 0
    page.on('request', (r) => {
      if (r.url().includes('app.bsky.notification.updateSeen')) seenCalls++
      if (r.url().includes('app.bsky.notification.listNotifications')) cursors.push(new URL(r.url()).searchParams.get('cursor'))
    })
    await page.goto(BASE + '/notification')
    await page.getByRole('tab', { name: 'すべて' }).waitFor()
    await page.waitForTimeout(1000)
    await loadAll(page)
    check(cursors.includes('40'), `${width}px 2 ページ目を読んだ (cursor=40)`)
    // いいね 50 件 (ミュート中の 1 人を除く 49 人) → 1 件。リポスト 2 件 → 1 件。フォロー 1 件
    check((await rows(page)) === 3, `${width}px ページの境目をまたいでも 3 件にまとまる (${await rows(page)})`)
    const t1 = await text(page)
    check(
      t1.includes('ユーザー0、ユーザー1 ほか 47 人があなたの投稿にいいねしました'),
      `${width}px いいね: 2 人の名前とほか 47 人 (ミュート中の人を数えない)`,
    )
    check(t1.includes('ユーザー0、ユーザー1 があなたの投稿をリポストしました'), `${width}px リポスト 2 人: 名前を並べる`)
    check(!t1.includes('ユーザー20'), `${width}px ミュート中の人の名前を出さない`)
    check(
      (await page.locator('.notification-group__avatars').last().locator('.user-avatar').count()) === 5,
      `${width}px アイコンは 5 つまで`,
    )

    // 人の一覧
    await page.getByRole('button', { name: '49 人を表示' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await page.waitForTimeout(500)
    check((await dialog.locator('.actor-item').count()) === 49, `${width}px 人の一覧に 49 人`)
    check(!(await dialog.innerText()).includes('ユーザー20'), `${width}px 一覧にもミュート中の人を出さない`)
    const scrollD = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    check(scrollD <= 0, `${width}px 一覧を開いても横スクロールなし (${scrollD})`)
    const vd = await audit(page)
    check(vd.length === 0, `${width}px 一覧の axe 違反 0 ${vd.join(' / ')}`)
    await page.screenshot({ path: `${OUT}/notification-group-${width}-people.png` })
    await dialog.getByRole('link', { name: /ユーザー5/ }).click()
    await page.waitForURL('**/profile/**')
    await page.goBack()
    await page.waitForTimeout(800)
    check((await page.getByRole('dialog').count()) === 0, `${width}px 人のページから戻ったら一覧は閉じている`)

    await page.evaluate(() => window.scrollTo(0, 0))
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    check(scroll <= 0, `${width}px 横スクロールなし (${scroll})`)
    const v = await audit(page)
    check(v.length === 0, `${width}px axe 違反 0 ${v.join(' / ')}`)
    await page.screenshot({ path: `${OUT}/notification-group-${width}.png` })

    // フォロー中の人だけ: u0〜u9 (10 人) のいいね・リポスト 2 人・フォロー中の A
    const seenBefore = seenCalls
    await page.getByLabel('フォロー中の人だけ').check()
    await page.waitForTimeout(1200)
    await loadAll(page)
    const t2 = await text(page)
    check((await rows(page)) === 3 && t2.includes('ほか 8 人'), `${width}px フォロー中の人だけ: 3 件、いいねは 10 人`)
    check(seenCalls === seenBefore, `${width}px フォロー中の人だけでは既読にしない`)

    // タブの切り替え (フォロー中の人だけのまま)
    await page.getByRole('tab', { name: 'フォロー' }).click()
    await page.waitForTimeout(1000)
    check((await rows(page)) === 1, `${width}px フォローのタブ: 1 件`)
    await page.getByLabel('フォロー中の人だけ').uncheck()
    await page.waitForTimeout(800)
    await page.getByRole('tab', { name: 'すべて' }).click()
    await page.waitForTimeout(1200)
    await loadAll(page)
    check((await rows(page)) === 3 && (await text(page)).includes('ほか 47 人'), `${width}px すべてに戻すと 3 件・ほか 47 人`)

    // 速い切り替え: フォロー中の人だけをオン → すぐオフ。前の結果が混ざらない
    await page.getByLabel('フォロー中の人だけ').check()
    await page.getByLabel('フォロー中の人だけ').uncheck()
    await page.waitForTimeout(1500)
    await loadAll(page)
    check((await rows(page)) === 3 && (await text(page)).includes('ほか 47 人'), `${width}px 速いオン・オフのあとも すべての 3 件`)

    // ミュート・ブロックのメニュー (#109) は相手が 1 人の通知だけ。ダイアログは一覧の外の 1 つに対象を渡して開く
    check((await page.getByRole('button', { name: /への操作$/ }).count()) === 1, `${width}px 相手のメニューはまとめていない通知だけ`)
    await page.getByRole('button', { name: 'AT Protocol への操作' }).click()
    await page.locator('.v-overlay--active .v-list-item-title').getByText('ミュート', { exact: true }).click()
    await page.waitForTimeout(500)
    const muteDialog = page.getByRole('dialog')
    check(
      new Set((await muteDialog.innerText()).split(/[\s@（）()]+/)).has('atproto.com'),
      `${width}px ミュートのダイアログが相手 (atproto.com) で開く`,
    )
    await muteDialog.getByRole('button', { name: 'キャンセル' }).click()
    await page.waitForTimeout(400)
    check((await page.getByRole('dialog').count()) === 0, `${width}px キャンセルで閉じる`)

    // 設定でオフ: まとめない (49 + 2 + 1 件)、スイッチを出さない
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
      s.features = { ...(s.features || {}), notificationGroup: false, notificationFollowingOnly: false }
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    })
    await page.reload()
    await page.waitForTimeout(1500)
    await loadAll(page)
    check((await rows(page)) === 52, `${width}px 設定でオフ: まとめずに 52 件 (${await rows(page)})`)
    check((await page.getByLabel('フォロー中の人だけ').count()) === 0, `${width}px 設定でオフ: スイッチなし`)

    // デッキの通知の列 (PC のみ): まとめる
    if (!mobile) {
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
        s.features = { ...(s.features || {}), notificationGroup: true }
        localStorage.setItem('redocean-settings', JSON.stringify(s))
      })
      await page.goto(BASE + '/deck')
      await page.waitForTimeout(2500)
      const col = page.locator('.deck-column__body').filter({ has: page.locator('.deck-notification') })
      for (let i = 0; i < 4; i++) {
        await col.evaluate((el) => el.scrollTo(0, el.scrollHeight)).catch(() => undefined)
        await page.waitForTimeout(600)
      }
      check(
        (await page.locator('.deck-notification').count()) === 3,
        `デッキの通知の列もまとめる (${await page.locator('.deck-notification').count()})`,
      )
      const vk = await audit(page)
      check(vk.length === 0, `デッキ axe 違反 0 ${vk.join(' / ')}`)
      await page.screenshot({ path: `${OUT}/notification-group-deck.png` })
    }
    check(errors.length === 0, `${width}px JS エラーなし ${errors.join(' / ')}`)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
