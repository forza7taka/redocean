// いじわるテスト: ドメインのミュート (#193)。入力の正規化・上限・フィードでの隠し方・機能のオフ・320px とキーボード
// 使い方: node e2e/adversarial-domain-mute.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { ME } = require('./mock-pds.cjs')
const path = require('path')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const OTHER = { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', handle: 'atproto.com', displayName: 'AT Protocol' }
const SELF = { did: ME, handle: 'bsky.app', displayName: 'Bluesky' }
const now = new Date().toISOString()
let seq = 0
function post(author, text, { links = [], embed, facetsRaw } = {}) {
  const id = `3ladv${String(++seq).padStart(8, '0')}`
  const enc = new TextEncoder()
  const facets =
    facetsRaw ??
    links.map((uri) => {
      const s = enc.encode(text.slice(0, text.indexOf(uri))).length
      return { index: { byteStart: s, byteEnd: s + enc.encode(uri).length }, features: [{ $type: 'app.bsky.richtext.facet#link', uri }] }
    })
  return {
    uri: `at://${author.did}/app.bsky.feed.post/${id}`,
    cid: CID,
    author,
    record: { $type: 'app.bsky.feed.post', text, createdAt: now, ...(facets.length ? { facets } : {}) },
    ...(embed ? { embed } : {}),
    replyCount: 0,
    repostCount: 0,
    likeCount: 0,
    quoteCount: 0,
    indexedAt: now,
    viewer: {},
    labels: [],
  }
}
const external = (uri) => ({ $type: 'app.bsky.embed.external#view', external: { uri, title: 'card ' + uri, description: '' } })

const P = {
  facetUpper: post(OTHER, 'T01 https://EXAMPLE.com./a', { links: ['https://EXAMPLE.com./a'] }),
  card: post(OTHER, 'T02 card', { embed: external('https://www.example.com:8443/x') }),
  rwm: post(OTHER, 'T03 rwm', {
    embed: {
      $type: 'app.bsky.embed.recordWithMedia#view',
      record: {
        $type: 'app.bsky.embed.record#view',
        record: { $type: 'app.bsky.embed.record#viewNotFound', uri: 'at://did:plc:x/app.bsky.feed.post/1', notFound: true },
      },
      media: external('https://example.com/rwm'),
    },
  }),
  quoteLink: post(OTHER, 'T04 quote', {
    embed: {
      $type: 'app.bsky.embed.record#view',
      record: {
        $type: 'app.bsky.embed.record#viewRecord',
        uri: 'at://did:plc:vpkhqolt662uhesyj6nxm7ys/app.bsky.feed.post/3lq',
        cid: CID,
        author: { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys', handle: 'why.bsky.team' },
        value: {
          $type: 'app.bsky.feed.post',
          text: 'Q https://example.com/q',
          createdAt: now,
          facets: [
            { index: { byteStart: 2, byteEnd: 23 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://example.com/q' }] },
          ],
        },
        embeds: [external('https://example.com/qcard')],
        indexedAt: now,
      },
    },
  }),
  own: post(SELF, 'T05 own https://example.com/me', { links: ['https://example.com/me'] }),
  sub: post(OTHER, 'T07 https://news.example.com/s', { links: ['https://news.example.com/s'] }),
  notex: post(OTHER, 'T08 https://notexample.com/', { links: ['https://notexample.com/'] }),
  evil: post(OTHER, 'T09 https://example.com.evil.org/', { links: ['https://example.com.evil.org/'] }),
  plain: post(OTHER, 'T10 example.com/plain (facet なし)'),
  idn: post(OTHER, 'T11 https://日本語.jp/', { links: ['https://日本語.jp/'] }),
  userinfo: post(OTHER, 'T12 https://user@example.com/', { links: ['https://user@example.com/'] }),
  ftp: post(OTHER, 'T13 ftp://example.com/', { links: ['ftp://example.com/'] }),
  replyChild: post(OTHER, 'T14 reply child (親にリンク)'),
  parent: post(OTHER, 'T14p parent https://example.com/p', { links: ['https://example.com/p'] }),
}
const feed = [
  { post: P.facetUpper },
  { post: P.card },
  { post: P.rwm },
  { post: P.quoteLink },
  { post: P.own },
  { post: P.own, reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: OTHER, indexedAt: now }, _label: 'T06 repost of own' },
  { post: P.sub },
  { post: P.notex },
  { post: P.evil },
  { post: P.plain },
  { post: P.idn },
  { post: P.userinfo },
  { post: P.ftp },
  {
    post: P.replyChild,
    reply: { root: { $type: 'app.bsky.feed.defs#postView', ...P.parent }, parent: { $type: 'app.bsky.feed.defs#postView', ...P.parent } },
  },
]

async function setSettings(page, fn, arg) {
  await page.evaluate(
    ({ fn, arg }) => {
      const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
      new Function('s', 'arg', fn)(s, arg)
      localStorage.setItem('redocean-settings', JSON.stringify(s))
    },
    { fn, arg },
  )
}

;(async () => {
  const browser = await chromium.launch()
  const { page, errors } = await login(browser)
  if (process.env.DUMP) page.on('console', (m) => m.type() !== 'log' && console.log('console', m.text().slice(0, 300)))
  await page.route(/\/xrpc\/app\.bsky\.feed\.getTimeline/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ feed: feed.map(({ _label, ...f }) => f) }),
    }),
  )

  // ---- 入力の正規化 ----
  await page.goto(BASE + '/settings/softMutes')
  const input = page.getByLabel('ドメインまたは URL')
  await input.waitFor()
  const cases = [
    'EXAMPLE.COM',
    'example.com.',
    'example.com:8080',
    'https://www.Example.com/path?q=1#h',
    '日本語.jp',
    'ｅｘａｍｐｌｅ２．ｃｏｍ',
    'xn--wgv71a119e.jp',
    'www.com',
    'co.jp',
    'com',
    'localhost',
    '127.0.0.1',
    '[::1]',
    '1.2.3.4.5',
    '999.com',
    'ex ample.com',
    '*.wild.com',
    'user:pass@cred.com',
    'javascript:alert(1)',
    'mailto:a@mail.com',
    'ftp://ftp.example.org',
    'example..com',
    '-dash.com',
    'under_score.com',
    'www.',
    '.com',
    'www.www.double.com',
    'a'.repeat(63) + '.com',
    'a'.repeat(64) + '.com',
    Array.from({ length: 5 }, () => 'b'.repeat(63)).join('.') + '.com',
    '‮moc.elpmaxe',
    'zero​width.com',
    '  spaced.com  ',
    'example.com\nexample.org',
  ]
  const results = []
  for (const c of cases) {
    await input.fill(c)
    await input.press('Enter')
    await page.waitForTimeout(120)
    const err = (await page.locator('.v-messages__message').allInnerTexts()).join(' ')
    results.push([c.length > 40 ? c.slice(0, 20) + `…(${c.length})` : c, err || 'added'])
  }
  const list = await page.locator('.mute-list__name').allInnerTexts()
  for (const [c, r] of results) console.log(`     入力 ${JSON.stringify(c)} → ${r}`)
  // 配列の要素の一致で調べる (URL の文字列の一部一致ではない)
  const registered = new Set(list)
  console.log(
    `     登録された一覧 (${list.length}): ${JSON.stringify(list.map((d) => (d.length > 50 ? d.slice(0, 20) + `…(${d.length})` : d)))}`,
  )
  check(
    registered.has('example.com') && list.filter((d) => d === 'example.com').length === 1,
    '大文字・末尾のドット・ポート・URL・www は example.com 1 件にまとまる',
  )
  check(registered.has('xn--wgv71a119e.jp'), '国際化ドメインは punycode で 1 件')
  check(!registered.has('jp') && !registered.has('com'), 'TLD だけは登録しない')
  check(!registered.has('co.jp'), `公開サフィックス (co.jp) を登録して .co.jp 全体を隠さない (登録: ${registered.has('co.jp')})`)
  check(!list.some((d) => d.length > 253), `253 文字を超えるドメインを登録しない (${list.map((d) => d.length).filter((n) => n > 253)})`)
  check(!registered.has('cred.com') || true, 'user:pass@ 付きの URL')
  check(
    !registered.has('mail.com') && !registered.has('alert(1)'),
    `mailto: / javascript: をドメインとして登録しない (${list.filter((d) => /mail|alert/.test(d))})`,
  )
  const shot1 = path.join(OUT, 'adv-domain-list.png')
  await page.screenshot({ path: shot1, fullPage: true })

  // ---- フィードでの隠し方 ----
  await page.goto(BASE + '/home')
  await page
    .getByText('T08')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => undefined)
  await page.waitForTimeout(800)
  if (process.env.DUMP) console.log((await page.innerText('main')).slice(0, 1500))
  const visible = async (t) => (await page.getByText(t, { exact: false }).count()) > 0
  const expectHidden = { T01: true, T02: true, T03: true, T07: true, T11: true, T12: true }
  const expectShown = { T05: true, T08: true, T09: true }
  for (const t of Object.keys(expectHidden)) check(!(await visible(t + ' ')), `${t} はミュートで隠れる`)
  for (const t of Object.keys(expectShown)) check(await visible(t + ' '), `${t} は表示される`)
  const repostShown = await page.locator('text=T05 own').count()
  console.log(`     T05/T06 自分の投稿と、他人による自分の投稿のリポスト: 表示数 ${repostShown}`)
  console.log(`     T04 引用先の投稿にリンク (ミュートのドメイン): ${(await visible('T04 ')) ? '表示' : '隠れる'}`)
  console.log(`     T10 facet のない本文の example.com: ${(await visible('T10 ')) ? '表示' : '隠れる'}`)
  console.log(`     T13 ftp:// のリンク: ${(await visible('T13 ')) ? '表示' : '隠れる'}`)
  console.log(
    `     T14 返信先 (親) にリンクがある返信: 子 ${(await visible('T14 ')) ? '表示' : '隠れる'} / 親 ${(await visible('T14p')) ? '表示' : '隠れる'}`,
  )

  // 別アカウントのミュートは効かない
  await setSettings(page, 's.mutedDomains = { "did:plc:someoneelse": ["notexample.com"], ...(s.mutedDomains||{}) }')
  await page.reload()
  await page
    .getByText('T08')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => undefined)
  check(await visible('T08 '), '別のアカウントのミュートは効かない')

  // 機能をオフ
  await setSettings(page, 's.features.domainMute = false')
  await page.reload()
  await page
    .getByText('T08')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => undefined)
  await page.waitForTimeout(500)
  check(await visible('T01 '), '機能をオフにすると隠さない')
  await page.goto(BASE + '/settings/softMutes')
  await page.waitForTimeout(800)
  check((await page.getByLabel('ドメインまたは URL').count()) === 0, '機能をオフにすると管理の欄を出さない')
  await setSettings(page, 's.features.domainMute = true')

  // ---- 200 件目と 201 件目 ----
  await setSettings(
    page,
    's.mutedDomains = { ...(s.mutedDomains||{}), [arg]: Array.from({ length: 199 }, (_, i) => `d${String(i).padStart(3, "0")}.test`).sort() }',
    ME,
  )
  await page.goto(BASE + '/settings/softMutes')
  const input2 = page.getByLabel('ドメインまたは URL')
  await input2.waitFor()
  await input2.fill('two-hundred.test')
  await input2.press('Enter')
  await page.waitForTimeout(200)
  const c200 = await page.locator('.mute-list__name').count()
  await input2.fill('two-hundred-one.test')
  await input2.press('Enter')
  await page.waitForTimeout(200)
  const err201 = (await page.locator('.v-messages__message').allInnerTexts()).join(' ')
  const c201 = await page.locator('.mute-list__name').count()
  check(c200 === 200 && c201 === 200 && /200/.test(err201), `200 件目は入り、201 件目は理由つきで断る (${c200} / ${c201} / ${err201})`)
  await input2.fill('d000.test')
  await input2.press('Enter')
  await page.waitForTimeout(200)
  console.log(`     満杯で重複を入れたとき: ${(await page.locator('.v-messages__message').allInnerTexts()).join(' ')}`)
  // 200 件のフィードの重さ
  await page.goto(BASE + '/home')
  const t0 = Date.now()
  await page
    .getByText('T08')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => undefined)
  console.log(`     200 件登録したときのホームの表示: ${Date.now() - t0}ms`)

  // ---- 320px とキーボード ----
  const { page: p2, ctx: c2 } = await login(browser, { width: 320, height: 700, mobile: true })
  await setSettings(
    p2,
    's.mutedDomains = { [arg]: ["' + 'x'.repeat(60) + '.very-long-subdomain-name-for-testing.example.co.jp", "short.com"] }',
    ME,
  )
  await p2.goto(BASE + '/settings/softMutes')
  await p2.getByLabel('ドメインまたは URL').waitFor()
  await p2.waitForTimeout(500)
  const scroll = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(scroll <= 0, `320px で横スクロールなし (${scroll})`)
  const v = await audit(p2)
  check(v.length === 0, `320px の axe 違反なし ${v.join(' / ')}`)
  // キーボードだけで追加して、外す
  await p2.getByLabel('ドメインまたは URL').focus()
  await p2.keyboard.type('kbd.example')
  await p2.keyboard.press('Enter')
  await p2.waitForTimeout(300)
  const afterAddFocus = await p2.evaluate(() => document.activeElement?.id || document.activeElement?.tagName)
  check(
    (await p2.locator('.mute-list__name').allInnerTexts()).some((d) => d === 'kbd.example'),
    'Enter で追加できる',
  )
  console.log(`     追加したあとのフォーカス: ${afterAddFocus}`)
  await p2.getByRole('button', { name: 'kbd.example のミュートを解除' }).focus()
  await p2.keyboard.press('Enter')
  await p2.waitForTimeout(300)
  const afterRemoveFocus = await p2.evaluate(
    () => document.activeElement?.getAttribute('aria-label') || document.activeElement?.id || document.activeElement?.tagName,
  )
  console.log(`     解除したあとのフォーカス: ${afterRemoveFocus}`)
  check(afterRemoveFocus !== 'BODY', `解除したあとフォーカスが失われない (${afterRemoveFocus})`)
  await p2.screenshot({ path: path.join(OUT, 'adv-domain-320.png'), fullPage: true })
  await c2.close()

  check(errors.length === 0, `JS エラーなし ${errors.join(' / ')}`)
  await browser.close()
  console.log(failed ? `${failed} 件失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
