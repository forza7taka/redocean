// 投稿まわりの小さな機能の確認 (モック PDS):
//   #108 画像の埋め込み情報から ALT の初期値、#100 内容ラベル、#96 投稿タグ (付与と表示)、
//   #113 記事リンクカードの詳細、#97 DM の埋め込み画像を隠す
// PC 1280px・390px・320px で確かめ、スクリーンショット (e2e/out/small-post-*.png) と axe の結果を出す
// 使い方: node e2e/small-post.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
const path = require('path')
const { chromium } = require('playwright')
const { lexicons, jsonToLex } = require('@atproto/api')
const { BASE, OUT, login, audit } = require('./helpers.cjs')
const { posted } = require('./mock-pds.cjs')

let failed = 0
function check(ok, label) {
  console.log(`${ok ? 'OK  ' : 'NG  '} ${label}`)
  if (!ok) failed++
}

// ---- テスト用の画像 (埋め込み情報つき) ----
const latin = (s) => [...s].map((c) => c.charCodeAt(0))
const utf8 = (s) => [...Buffer.from(s, 'utf8')]

/** IFD0 に ImageDescription (0x010E) だけを持つ TIFF (リトルエンディアン) */
function tiff(description) {
  const text = [...utf8(description), 0]
  const u16 = (n) => [n & 0xff, n >> 8]
  const u32 = (n) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24]
  return [0x49, 0x49, ...u16(42), ...u32(8), ...u16(1), ...u16(0x010e), ...u16(2), ...u32(text.length), ...u32(26), ...u32(0), ...text]
}

/** JPEG の SOI の直後に Exif (APP1) を差し込む */
function withExif(jpeg, description) {
  const payload = [...latin('Exif\0\0'), ...tiff(description)]
  const seg = Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload])
  return Buffer.concat([jpeg.subarray(0, 2), seg, jpeg.subarray(2)])
}

/** PNG の IEND の前に tEXt チャンクを差し込む (CRC は読まないので 0) */
function withPngText(png, keyword, text) {
  const data = Buffer.from([...latin(keyword), 0, ...latin(text)])
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const chunk = Buffer.concat([len, Buffer.from('tEXt'), data, Buffer.alloc(4)])
  const iend = png.length - 12
  return Buffer.concat([png.subarray(0, iend), chunk, png.subarray(iend)])
}

async function makeImage(page, type) {
  const bytes = await page.evaluate(async (type) => {
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 240
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#c04020'
    ctx.fillRect(0, 0, 320, 240)
    const blob = await new Promise((r) => c.toBlob(r, type, 0.9))
    return [...new Uint8Array(await blob.arrayBuffer())]
  }, type)
  return Buffer.from(bytes)
}

// ---- #96 / #113 の表示用の投稿 (タグ付き・記事リンクカードの詳細つき) ----
const AUTHOR = { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', handle: 'atproto.com', displayName: 'AT Protocol' }
const POST_URI = `at://${AUTHOR.did}/app.bsky.feed.post/3ksmallpost2a`
const THUMB =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="382" height="200"><rect width="382" height="200" fill="#305080"/></svg>',
  )
const ICON =
  'data:image/svg+xml,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#a90000"/></svg>')
const threadPost = {
  $type: 'app.bsky.feed.defs#postView',
  uri: POST_URI,
  cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
  author: AUTHOR,
  record: {
    $type: 'app.bsky.feed.post',
    text: '記事を書きました',
    createdAt: new Date(Date.now() - 3600e3).toISOString(),
    tags: ['redocean', '日本語のタグ', 'とても長いタグの名前がここに入りますとても長いタグの名前がここに入ります'],
  },
  embed: {
    $type: 'app.bsky.embed.external#view',
    external: {
      uri: 'https://example.com/articles/atproto',
      title: 'AT Protocol の仕組みを解説する長めのタイトルの記事',
      description: '分散型 SNS のプロトコルについての解説記事です。',
      thumb: THUMB,
      createdAt: '2026-11-20T09:00:00.000Z',
      readingTime: 8,
      source: { uri: 'at://did:plc:pub/site.standard.publication/self', title: 'Example Publication', icon: ICON },
      associatedProfiles: [
        { did: 'did:plc:a1', handle: 'alice.example.com', displayName: 'Alice' },
        { did: 'did:plc:a2', handle: 'bob.example.com', displayName: 'Bob' },
        { did: 'did:plc:a3', handle: 'carol.example.com', displayName: 'Carol' },
        { did: 'did:plc:a4', handle: 'dave.example.com', displayName: 'Dave' },
      ],
    },
  },
  replyCount: 0,
  repostCount: 0,
  likeCount: 0,
  quoteCount: 0,
  indexedAt: new Date().toISOString(),
  labels: [],
  viewer: {},
}

async function hasHorizontalScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
}

async function audited(page, label) {
  const v = await audit(page)
  check(v.length === 0, `${label}: axe の違反 0 件${v.length ? ' ' + v.join(' / ') : ''}`)
  check(!(await hasHorizontalScroll(page)), `${label}: 横スクロールなし`)
}

;(async () => {
  const browser = await chromium.launch()
  for (const [width, tag] of [
    [1280, 'pc'],
    [390, 'sp'],
    [320, 'sp320'],
  ]) {
    console.log(`---- ${tag} (${width}px) ----`)
    const { page, errors } = await login(browser, { width, mobile: width < 600 })
    const shot = (name) => page.screenshot({ path: path.join(OUT, `small-post-${name}-${tag}.png`), fullPage: true })
    await page.route('https://mock.pds.test/xrpc/com.atproto.repo.uploadBlob', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          blob: {
            $type: 'blob',
            ref: { $link: 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku' },
            mimeType: 'image/jpeg',
            size: 1000,
          },
        }),
      }),
    )
    await page.route('https://mock.pds.test/xrpc/app.bsky.feed.getPostThread**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ thread: { $type: 'app.bsky.feed.defs#threadViewPost', post: threadPost, replies: [] } }),
      }),
    )

    // ---- #108 ALT の初期値 ----
    await page.goto(BASE + '/post')
    await page.waitForTimeout(1000)
    const jpeg = withExif(await makeImage(page, 'image/jpeg'), '夕焼けの海に浮かぶ小さな船')
    const png = withPngText(await makeImage(page, 'image/png'), 'Description', 'A red square drawn on a canvas')
    const plain = await makeImage(page, 'image/jpeg')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: '画像を追加' }).click()
    await (
      await chooser
    ).setFiles([
      { name: 'sea.jpg', mimeType: 'image/jpeg', buffer: jpeg },
      { name: 'square.png', mimeType: 'image/png', buffer: png },
      { name: 'plain.jpg', mimeType: 'image/jpeg', buffer: plain },
    ])
    await page.waitForTimeout(800)
    const alts = await page.getByLabel('代替テキスト (ALT)').evaluateAll((els) => els.map((e) => e.value))
    check(alts[0] === '夕焼けの海に浮かぶ小さな船', `JPEG の Exif から ALT (${alts[0]})`)
    check(alts[1] === 'A red square drawn on a canvas', `PNG の tEXt から ALT (${alts[1]})`)
    check(alts[2] === '', '埋め込み情報のない画像は空のまま')
    check((await page.getByText('画像の情報から入力しました').count()) === 2, '初期値を入れたことを表示')

    // ---- #100 内容ラベル ----
    check(await page.getByText('「ラベル」から内容ラベルを付けてください').isVisible(), 'ラベルの付け忘れの注意を表示')
    await page.getByRole('button', { name: 'ラベル', exact: true }).click()
    await page.getByRole('dialog').waitFor()
    await page.getByRole('radio', { name: /^ヌード/ }).check()
    await page.getByRole('checkbox', { name: /刺激の強いメディア/ }).check()
    await audited(page, 'ラベルの画面')
    await shot('labels')
    await page.getByRole('button', { name: '閉じる' }).click()
    await page.waitForTimeout(300)
    const labelBtn = page.getByRole('button', { name: 'ラベル: ヌード・刺激の強いメディア' })
    check(await labelBtn.isVisible(), 'ボタンに選んだラベルを表示')
    const box = await labelBtn.boundingBox()
    check(
      box && box.x >= 0 && box.x + box.width <= width,
      `ラベルのボタンが画面からはみ出さない (${box && Math.round(box.x + box.width)}px)`,
    )
    check(!(await page.getByText('「ラベル」から内容ラベルを付けてください').isVisible()), 'ラベルを付けたら注意を消す')

    // ---- #96 投稿タグ ----
    await page.getByRole('button', { name: 'タグ', exact: true }).click()
    const tagInput = page.getByLabel('タグを追加')
    await tagInput.fill('#redocean')
    await tagInput.press('Enter')
    await tagInput.fill('a b')
    await tagInput.press('Enter')
    check(await page.getByText('タグに空白は使えません').isVisible(), '空白を含むタグは理由を表示')
    await tagInput.fill('日本語')
    await page.getByRole('button', { name: '追加', exact: true }).click()
    await tagInput.fill('redocean')
    await tagInput.press('Enter')
    check(await page.getByText('同じタグがあります').isVisible(), '重複したタグは理由を表示')
    await tagInput.fill('入力途中')
    check(await page.getByRole('button', { name: 'タグ「日本語」を外す' }).isVisible(), 'タグを外すボタンに名前がある')
    await page.getByLabel('本文').fill('タグとラベルのテスト')
    await audited(page, '投稿画面')
    await shot('compose')

    const before = posted.length
    await page.getByRole('button', { name: '投稿する' }).click()
    await page.waitForURL('**/home', { timeout: 30000 }).catch(() => undefined)
    const record = posted.slice(before).find((p) => p.collection === 'app.bsky.feed.post')?.record
    check(
      JSON.stringify(record?.tags) === JSON.stringify(['redocean', '日本語', '入力途中']),
      `tags を書く (${JSON.stringify(record?.tags)})`,
    )
    check(
      JSON.stringify(record?.labels) ===
        JSON.stringify({ $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'nudity' }, { val: 'graphic-media' }] }),
      `labels (selfLabels) を書く (${JSON.stringify(record?.labels)})`,
    )
    check(record?.embed?.images?.[0]?.alt === '夕焼けの海に浮かぶ小さな船', 'ALT の初期値がそのまま投稿される')
    try {
      lexicons.assertValidRecord('app.bsky.feed.post', jsonToLex(record))
      check(true, 'タグ・ラベル付きの投稿レコードは lexicon に合う')
    } catch (e) {
      check(false, `lexicon の検証: ${e.message}`)
    }

    // ---- #96 タグの表示・#113 記事リンクカードの詳細 ----
    await page.goto(BASE + '/thread/' + encodeURIComponent(POST_URI))
    await page.waitForTimeout(2000)
    const tagLink = page.getByRole('link', { name: '#日本語のタグ' })
    check(await tagLink.isVisible(), '投稿のタグを表示')
    check(decodeURIComponent((await tagLink.getAttribute('href')) ?? '').includes('q=#日本語のタグ'), 'タグは「#タグ」の検索へのリンク')
    check(await page.getByText('Example Publication').isVisible(), '配信元を表示')
    check(await page.getByText('8 分で読めます').isVisible(), '読了時間を表示')
    check(await page.locator('.external-card time[datetime="2026-11-20T09:00:00.000Z"]').isVisible(), '公開日を表示')
    check(await page.getByText('書き手: Alice, Bob, Carol ほか 1 人').isVisible(), '書き手を表示 (3 人まで)')
    await audited(page, 'スレッド')
    await shot('thread')
    await tagLink.click()
    await page.waitForURL('**/search?**')
    check(decodeURIComponent(page.url()).includes('q=#日本語のタグ'), 'タグを押すと検索する')

    // ---- #97 DM の埋め込み画像を隠す ----
    await page.goto(BASE + '/messages/c1')
    await page.waitForTimeout(2000)
    const hiddenText = page.getByText('フォローしていない相手からの画像を隠しています')
    check(await hiddenText.isVisible(), 'フォローしていない相手からの画像を隠す')
    check((await page.locator('.chat-bubble img[alt="青い四角"]').count()) === 0, '隠している間は画像を読み込まない')
    check(await page.getByText('写真です').isVisible(), '引用した投稿の本文は表示する')
    await audited(page, 'DM (隠した状態)')
    await shot('dm-hidden')
    await page.getByRole('button', { name: '表示する' }).click()
    await page.waitForTimeout(500)
    check(await page.locator('.chat-bubble img[alt="青い四角"]').first().isVisible(), '「表示する」で画像を表示')
    await audited(page, 'DM (表示した状態)')
    await shot('dm-shown')

    // 設定でオフにすると隠さない
    await page.goto(BASE + '/settings')
    await page.waitForTimeout(1000)
    const toggle = page.getByLabel('DM でフォローしていない相手から届いた画像・動画を、押すまで隠す')
    await toggle.scrollIntoViewIfNeeded()
    await toggle.click()
    await page.goto(BASE + '/messages/c1?off=1')
    await page.waitForTimeout(2000)
    check((await page.getByText('フォローしていない相手からの画像を隠しています').count()) === 0, '設定がオフなら隠さない')

    check(errors.length === 0, `JS エラーなし${errors.length ? ' ' + errors.join(' / ') : ''}`)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `${failed} 件の失敗` : 'すべて成功')
  process.exit(failed ? 1 : 0)
})()
