// #104 リスト・カスタムフィードでリポスト・引用を隠す、人ごとにリポストを隠す
// 使い方: node e2e/repost-filter.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
// ホームの 2 つ目のタブ (Discover) に、作った投稿を返す。atproto.com のリポスト・引用・自分の投稿のリポスト・自分のリポストを含む
const { chromium } = require('playwright')
const { lexicons } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { install, calls, ME } = require('./mock-pds.cjs')

const FEED = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot'
const ALICE = { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', handle: 'atproto.com', displayName: 'AT Protocol' }
const BOB = { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys', handle: 'why.bsky.team', displayName: 'Paul' }
const MEP = { did: ME, handle: 'bsky.app', displayName: 'Bluesky' }
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const now = new Date().toISOString()
let n = 0
function post(author, text, embed) {
  n++
  return {
    uri: `at://${author.did}/app.bsky.feed.post/3lmockpost${String(n).padStart(4, '0')}`,
    cid: CID,
    author,
    record: { $type: 'app.bsky.feed.post', text, createdAt: now },
    indexedAt: now,
    ...(embed ? { embed } : {}),
  }
}
const repost = (by) => ({ $type: 'app.bsky.feed.defs#reasonRepost', by, indexedAt: now })
const quoted = post(BOB, '引用された投稿')
const quoteEmbed = {
  $type: 'app.bsky.embed.record#view',
  record: { $type: 'app.bsky.embed.record#viewRecord', uri: quoted.uri, cid: CID, author: BOB, value: quoted.record, indexedAt: now },
}
const FEED_ITEMS = [
  { post: post(ALICE, 'アリス本人の投稿') },
  { post: post(BOB, 'アリスがリポストしたボブの投稿'), reason: repost(ALICE) },
  { post: post(ALICE, 'アリスの引用', quoteEmbed) },
  { post: post(MEP, 'アリスがリポストした自分の投稿'), reason: repost(ALICE) },
  { post: post(BOB, '自分がリポストしたボブの投稿'), reason: repost(MEP) },
  { post: post(BOB, 'ボブのリポスト'), reason: repost(BOB) },
]

async function useMockFeed(page) {
  await page.route('https://mock.pds.test/xrpc/app.bsky.feed.getFeed**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ feed: FEED_ITEMS }),
      headers: { 'access-control-allow-origin': '*' },
    }),
  )
}

let failed = 0
function check(ok, label) {
  if (!ok) failed++
  console.log(`${ok ? 'OK  ' : 'NG  '}${label}`)
}

async function openDiscoverTab(page) {
  await page.goto(BASE + '/home')
  await page.getByRole('tab').nth(1).click()
  await page.getByText('アリス本人の投稿').waitFor({ timeout: 15000 })
}
const visible = (page, text) => page.getByText(text, { exact: true }).isVisible()

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    await useMockFeed(page)
    await openDiscoverTab(page)
    check(await visible(page, 'アリスがリポストしたボブの投稿'), `${tag}: はじめはリポストを表示する`)

    // --- フィードごと: リポストを隠す ---
    await page.getByRole('button', { name: 'このフィードの表示' }).click()
    const repostItem = page.getByRole('menuitemcheckbox', { name: 'リポストを隠す' })
    await repostItem.waitFor()
    check((await repostItem.getAttribute('aria-checked')) === 'false', `${tag}: メニューの状態 (オフ)`)
    await page.waitForTimeout(600)
    if (tag !== 'pc') await page.screenshot({ path: `${OUT}/repost-filter-${tag}-menu.png` })
    const menuAudit = await audit(page)
    check(menuAudit.length === 0, `${tag}: メニューを開いた状態の axe ${JSON.stringify(menuAudit)}`)
    const before = calls.filter((c) => c.nsid === 'app.bsky.actor.putPreferences').length
    await repostItem.click()
    await page.waitForTimeout(800)
    check((await repostItem.getAttribute('aria-checked')) === 'true', `${tag}: メニューの状態 (オン)`)
    const puts = calls.filter((c) => c.nsid === 'app.bsky.actor.putPreferences')
    check(puts.length === before + 1, `${tag}: putPreferences を 1 回呼ぶ`)
    const fv = puts.at(-1)?.body.preferences.find((p) => p.$type === 'app.bsky.actor.defs#feedViewPref' && p.feed === FEED)
    check(fv?.hideReposts === true, `${tag}: feedViewPref (feed にフィードの URI) に hideReposts を保存`)
    try {
      lexicons.assertValidXrpcInput('app.bsky.actor.putPreferences', puts.at(-1).body)
      check(true, `${tag}: putPreferences の入力が lexicon に合う`)
    } catch (e) {
      check(false, `${tag}: putPreferences の入力が lexicon に合う ${e.message}`)
    }
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check(!(await visible(page, 'アリスがリポストしたボブの投稿')), `${tag}: リポストが消える`)
    check(await visible(page, 'アリスの引用'), `${tag}: 引用は残る`)
    // 引用を隠す
    await page.getByRole('button', { name: 'このフィードの表示' }).click()
    await page.getByRole('menuitemcheckbox', { name: '引用を隠す' }).click()
    await page.waitForTimeout(800)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check(!(await visible(page, 'アリスの引用')), `${tag}: 引用が消える`)
    check(await visible(page, 'アリス本人の投稿'), `${tag}: 普通の投稿は残る`)
    // 戻す
    await page.getByRole('button', { name: 'このフィードの表示' }).click()
    await page.getByRole('menuitemcheckbox', { name: 'リポストを隠す' }).click()
    await page.waitForTimeout(500)
    await page.getByRole('menuitemcheckbox', { name: '引用を隠す' }).click()
    await page.waitForTimeout(800)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check(await visible(page, 'アリスがリポストしたボブの投稿'), `${tag}: 戻すとリポストが出る`)

    // --- 人ごと: atproto.com のリポストを隠す ---
    await page.goto(BASE + '/profile/atproto.com')
    await page.getByRole('button', { name: 'その他' }).first().click()
    await page.getByText('この人のリポストを隠す', { exact: true }).click()
    await page.waitForTimeout(300)
    if (tag === 'pc') {
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('redocean-settings')).hiddenReposters)
      check(JSON.stringify(stored).includes(ALICE.did), `${tag}: 端末に保存する`)
      // 設定の同期 (公開) を有効にしたときのレコードに入らないこと
      const sync = calls.filter((c) => c.nsid === 'com.atproto.repo.putRecord' && JSON.stringify(c.body).includes(ALICE.did))
      check(sync.length === 0, `${tag}: 公開の同期レコードに入れない`)
    }
    await openDiscoverTab(page)
    check(!(await visible(page, 'アリスがリポストしたボブの投稿')), `${tag}: 隠した人のリポストが消える`)
    check(await visible(page, 'アリス本人の投稿'), `${tag}: 隠した人本人の投稿は残る`)
    check(await visible(page, 'アリスの引用'), `${tag}: 隠した人の引用は残る`)
    check(await visible(page, 'アリスがリポストした自分の投稿'), `${tag}: 自分の投稿のリポストは残る`)
    check(await visible(page, '自分がリポストしたボブの投稿'), `${tag}: 自分のリポストは残る`)
    check(await visible(page, 'ボブのリポスト'), `${tag}: ほかの人のリポストは残る`)

    // 管理画面から外す
    await page.goto(BASE + '/settings/softMutes')
    await page.getByRole('heading', { name: 'リポストを隠す人' }).waitFor()
    await page.waitForTimeout(800)
    const v = await audit(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(v.length === 0 && !overflow, `${tag}: 管理画面の axe ${JSON.stringify(v)} 横スクロール ${overflow}`)
    await page.screenshot({ path: `${OUT}/repost-filter-${tag}-manage.png`, fullPage: true })
    await page.getByRole('button', { name: 'atproto.com のリポストを表示する' }).click()
    await page.waitForTimeout(300)
    check(await page.getByText('リポストを隠している人はいません').isVisible(), `${tag}: 一覧から外せる`)
    check(await page.evaluate(() => document.activeElement?.id === 'hidden-reposters-title'), `${tag}: 外したあとフォーカスが見出しに移る`)
    await openDiscoverTab(page)
    check(await visible(page, 'アリスがリポストしたボブの投稿'), `${tag}: 外すとリポストが出る`)

    // 機能をオフにすると入口が消える
    if (tag === 'pc') {
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('redocean-settings'))
        s.features.repostFilter = false
        localStorage.setItem('redocean-settings', JSON.stringify(s))
      })
      await page.reload()
      await page.getByRole('tab').nth(1).click()
      await page.waitForTimeout(1500)
      check((await page.getByRole('button', { name: 'このフィードの表示' }).count()) === 0, `${tag}: オフでフィードのメニューが消える`)
      await page.goto(BASE + '/profile/atproto.com')
      await page.getByRole('button', { name: 'その他' }).first().click()
      await page.waitForTimeout(300)
      check(
        (await page.getByText('この人のリポストを隠す', { exact: true }).count()) === 0,
        `${tag}: オフでプロフィールのメニューから消える`,
      )
    }
    check(errors.length === 0, `${tag}: JS エラーなし ${JSON.stringify(errors)}`)
    await page.context().close()
  }

  // --- 2 つのタブで別々の人を隠す ---
  {
    const { page: a, ctx } = await login(browser)
    const b = await ctx.newPage()
    await install(b)
    for (const [p, h] of [
      [a, 'atproto.com'],
      [b, 'did:plc:vpkhqolt662uhesyj6nxm7ys'],
    ]) {
      await p.goto(BASE + '/profile/' + h)
      await p
        .getByRole('button', { name: 'その他' })
        .first()
        .waitFor()
        .catch(async (e) => {
          await p.screenshot({ path: `${OUT}/repost-filter-tabs-${h}.png` })
          throw e
        })
    }
    for (const p of [a, b]) {
      await p.getByRole('button', { name: 'その他' }).first().click()
      await p.getByText('この人のリポストを隠す', { exact: true }).click()
      await p.waitForTimeout(500)
    }
    // A でほかの設定を変えても、B で足した人が消えない
    // (再読み込みせずに、A のメモリ上の設定から保存させる: 弱いミュートにする)
    await a.getByRole('button', { name: 'その他' }).first().click()
    await a.getByText('弱いミュート（フィードで隠す）', { exact: true }).click()
    await a.waitForTimeout(500)
    const stored = await a.evaluate(() =>
      (JSON.parse(localStorage.getItem('redocean-settings')).hiddenReposters['did:plc:z72i7hdynmk6r22z27h6tvur'] || []).map((e) => e.did),
    )
    check(
      stored.includes('did:plc:ewvi7nxzyoun6zhxrhs64oiz') && stored.includes('did:plc:vpkhqolt662uhesyj6nxm7ys'),
      `2 つのタブで隠した両方が残る ${JSON.stringify(stored)}`,
    )
    await ctx.close()
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
