// #167 スレッドの通し読み
// 使い方: node e2e/thread-reader.cjs (先に npm run build && npx vite preview --host 127.0.0.1 --port 4173)
// getPostThread を作ったスレッドで返す: 作者 (atproto.com) の連投・ほかの人の返信・枝分かれ・画像・150 件の連投・途中の削除
const { chromium } = require('playwright')
const { BASE, OUT, login, audit } = require('./helpers.cjs')

const A = { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', handle: 'atproto.com', displayName: 'AT Protocol' }
const B = { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys', handle: 'why.bsky.team', displayName: 'Paul' }
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'

/** id → { author, parent, text, image, deleted } */
const db = {}
let clock = 0
function add(id, author, parent, text, extra = {}) {
  db[id] = { author, parent, text, at: new Date(Date.UTC(2024, 0, 1, 0, 0, clock++)).toISOString(), ...extra }
}
// 短いスレッド
add('s0', A, null, '連投の 1 件目です。')
add('s1', A, 's0', '連投の 2 件目。画像つき。', { image: true })
add('s2', A, 's1', '連投の 3 件目。')
add('o1', B, 's0', 'ほかの人の返信')
add('o2', B, 's1', 'ほかの人の返信 2')
add('s3', A, 's2', '連投の 4 件目 (先に書いた枝)。')
add('s3b', A, 's2', '連投の 4 件目 (あとで書いた枝)。')
add('x1', A, 'o2', '作者がほかの人に返した返信')
// 150 件の連投
for (let i = 0; i < 150; i++) add(`l${i}`, A, i ? `l${i - 1}` : null, `長い連投 ${i + 1}`)
// 途中の削除
for (let i = 0; i < 4; i++) add(`d${i}`, A, i ? `d${i - 1}` : null, `削除のある連投 ${i + 1}`, i === 1 ? { deleted: true } : {})

const uriOf = (id) => `at://${db[id].author.did}/app.bsky.feed.post/3lread${id.padStart(6, '0')}`
const idOf = (uri) => Object.keys(db).find((k) => uriOf(k) === uri)
function postView(id) {
  const s = db[id]
  const replyCount = Object.keys(db).filter((k) => db[k].parent === id).length
  const record = { $type: 'app.bsky.feed.post', text: s.text, createdAt: s.at }
  if (s.parent) record.reply = { root: { uri: uriOf(s.parent), cid: CID }, parent: { uri: uriOf(s.parent), cid: CID } }
  const view = { uri: uriOf(id), cid: CID, author: s.author, record, indexedAt: s.at, replyCount, repostCount: 0, likeCount: 0 }
  if (s.image) {
    view.embed = {
      $type: 'app.bsky.embed.images#view',
      images: [
        {
          thumb: 'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:ewvi7nxzyoun6zhxrhs64oiz/bafkreia@jpeg',
          fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:ewvi7nxzyoun6zhxrhs64oiz/bafkreia@jpeg',
          alt: 'テスト画像',
          aspectRatio: { width: 4, height: 3 },
        },
      ],
    }
  }
  return view
}
function node(id, depth, parentHeight, withParent = true) {
  const s = db[id]
  if (!s || s.deleted)
    return { $type: 'app.bsky.feed.defs#notFoundPost', uri: s ? uriOf(id) : 'at://x/app.bsky.feed.post/x', notFound: true }
  const n = { $type: 'app.bsky.feed.defs#threadViewPost', post: postView(id) }
  if (withParent && s.parent && parentHeight > 0) n.parent = node(s.parent, 0, parentHeight - 1)
  if (depth > 0) {
    n.replies = Object.keys(db)
      .filter((k) => db[k].parent === id && !db[k].deleted)
      .map((k) => node(k, depth - 1, 0, false))
  }
  return n
}

const requests = []
/** true のあいだ、続きの取り直し (parentHeight 0) を失敗させる */
let failRefetch = false
async function useMockThread(page) {
  await page.route('https://mock.pds.test/xrpc/app.bsky.feed.getPostThread**', (route) => {
    const url = new URL(route.request().url())
    const uri = url.searchParams.get('uri')
    const depth = Number(url.searchParams.get('depth') ?? 6)
    const parentHeight = Number(url.searchParams.get('parentHeight') ?? 80)
    requests.push({ uri, depth, parentHeight })
    if (failRefetch && parentHeight === 0) return route.abort('failed')
    const id = idOf(uri)
    const body = id ? { thread: node(id, depth, parentHeight) } : { error: 'NotFound', message: 'Post not found' }
    return route.fulfill({
      status: id ? 200 : 400,
      contentType: 'application/json',
      body: JSON.stringify(body),
      headers: { 'access-control-allow-origin': '*' },
    })
  })
}

let failed = 0
function check(ok, label) {
  if (!ok) failed++
  console.log(`${ok ? 'OK  ' : 'NG  '}${label}`)
}
const readerPath = (id) => `/thread/${encodeURIComponent(uriOf(id))}/read`
const threadPath = (id) => `/thread/${encodeURIComponent(uriOf(id))}`

;(async () => {
  const browser = await chromium.launch()
  for (const [width, mobile, tag] of [
    [1280, false, 'pc'],
    [390, true, 'sp'],
    [320, true, 'sp320'],
  ]) {
    const { page, errors } = await login(browser, { width, mobile })
    await useMockThread(page)

    // スレッド画面の入口
    await page.goto(BASE + threadPath('s1'))
    const entry = page.getByRole('link', { name: '通しで読む（作者の連投だけを表示）' })
    await entry.waitFor({ timeout: 15000 })
    await page.waitForTimeout(500)
    const tv = await audit(page)
    check(tv.length === 0, `${tag}: スレッド画面の axe ${JSON.stringify(tv)}`)
    await page.screenshot({ path: `${OUT}/thread-reader-${tag}-thread.png` })
    await entry.click()
    await page.getByText('作者の連投 4 件').waitFor({ timeout: 15000 })
    const text = await page.locator('.reader').innerText()
    const order = ['連投の 1 件目', '連投の 2 件目', '連投の 3 件目', '連投の 4 件目 (先に書いた枝)'].map((s) => text.indexOf(s))
    check(
      order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])),
      `${tag}: 作者の連投を順に並べる`,
    )
    check(!text.includes('ほかの人の返信'), `${tag}: ほかの人の返信は除く`)
    check(!text.includes('作者がほかの人に返した返信'), `${tag}: 作者がほかの人に返した返信は除く`)
    check(!text.includes('あとで書いた枝'), `${tag}: 枝分かれは最初に書いた方`)
    check(text.includes('枝分かれしています'), `${tag}: 枝分かれを知らせる`)
    check((await page.getByRole('img', { name: 'テスト画像' }).count()) >= 1, `${tag}: 画像も並べる`)
    for (const r of requests)
      check(r.depth <= 1000 && r.parentHeight <= 1000, `${tag}: depth ${r.depth} / parentHeight ${r.parentHeight} が lexicon の上限以内`)
    requests.length = 0
    await page.waitForTimeout(800)
    const v = await audit(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(v.length === 0 && !overflow, `${tag}: axe ${JSON.stringify(v)} 横スクロール ${overflow}`)
    await page.screenshot({ path: `${OUT}/thread-reader-${tag}.png` })
    await page.screenshot({ path: `${OUT}/thread-reader-${tag}-full.png`, fullPage: true })

    // 取り直しに失敗したときの表示 (スマートフォン幅で崩れないか)
    failRefetch = true
    await page.goto(BASE + readerPath('l0'))
    await page.getByText('読み込めなかった続きがあります。').waitFor({ timeout: 15000 })
    await page.getByText('読み込めなかった続きがあります。').scrollIntoViewIfNeeded()
    await page.waitForTimeout(500)
    const iv = await audit(page)
    const io = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    check(iv.length === 0 && !io, `${tag}: 読み込めなかったときの表示の axe ${JSON.stringify(iv)} 横スクロール ${io}`)
    await page.screenshot({ path: `${OUT}/thread-reader-${tag}-incomplete.png` })
    failRefetch = false
    requests.length = 0

    if (tag === 'pc') {
      // 150 件の連投を末尾から開く
      await page.goto(BASE + readerPath('l149'))
      await page.getByText('作者の連投 150 件').waitFor({ timeout: 30000 })
      check(true, `${tag}: 150 件の連投を末尾から開いて全部読む (取得 ${requests.length} 回)`)
      requests.length = 0
      // 続きの取り直しに失敗したら知らせ、もう一度読める
      failRefetch = true
      await page.goto(BASE + readerPath('l0'))
      await page.getByText('読み込めなかった続きがあります。').waitFor({ timeout: 15000 })
      check(!(await page.getByText('作者の連投 150 件').isVisible()), `${tag}: 取り直しに失敗したら、最後まで読んだようには見せない`)
      check(await page.getByRole('link', { name: '続きをスレッドで見る' }).isVisible(), `${tag}: 失敗したときスレッドへの入口を出す`)
      failRefetch = false
      await page.getByRole('button', { name: 'もう一度読む' }).click()
      await page.getByText('作者の連投 150 件').waitFor({ timeout: 30000 })
      check(!(await page.getByText('読み込めなかった続きがあります。').isVisible()), `${tag}: もう一度読むと最後まで読める`)
      // 途中の削除
      await page.goto(BASE + readerPath('d3'))
      await page.getByText('作者の連投 2 件').waitFor({ timeout: 15000 })
      check(await page.getByText('削除されたか表示できない', { exact: false }).isVisible(), `${tag}: 途中の削除を知らせる`)
      // 連投のない投稿ではスレッド画面に入口を出さない
      await page.goto(BASE + threadPath('o1'))
      await page.getByText('ほかの人の返信', { exact: true }).first().waitFor({ timeout: 15000 })
      check(
        (await page.getByRole('link', { name: '通しで読む（作者の連投だけを表示）' }).count()) === 0,
        `${tag}: 連投がなければ入口を出さない`,
      )
      // 見つからない投稿
      await page.goto(BASE + '/thread/' + encodeURIComponent('at://did:plc:none/app.bsky.feed.post/zzz') + '/read')
      await page.getByText('投稿が見つかりません').waitFor({ timeout: 15000 })
      check(true, `${tag}: 見つからない投稿はエラーを表示する`)
      // 機能をオフにすると入口が消える
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
        s.features = { ...(s.features || {}), threadReader: false }
        localStorage.setItem('redocean-settings', JSON.stringify(s))
      })
      await page.goto(BASE + threadPath('s1'))
      await page.getByText('連投の 2 件目。画像つき。').first().waitFor({ timeout: 15000 })
      check((await page.getByRole('link', { name: '通しで読む（作者の連投だけを表示）' }).count()) === 0, `${tag}: オフで入口が消える`)
      await page.goto(BASE + readerPath('s1'))
      await page.getByText('スレッドの通し読みは設定でオフになっています。').waitFor({ timeout: 15000 })
      check(true, `${tag}: オフで直接開いても読み込まない`)
      // 開いたままオンにすると読み込む (KeepAlive で同じ画面に戻る)
      await page.getByRole('link', { name: '設定を開く' }).click()
      await page.getByLabel('スレッドの通し読み（作者の連投だけを 1 つの文章として読む。スレッド画面に入口）').click()
      await page.waitForTimeout(300)
      await page.goBack()
      await page.getByText('作者の連投 4 件').waitFor({ timeout: 15000 })
      check(true, `${tag}: オフで開いたあとオンにすると読み込む`)
    }
    check(errors.length === 0, `${tag}: JS エラーなし ${JSON.stringify(errors)}`)
    await page.context().close()
  }
  await browser.close()
  console.log(failed ? `\n${failed} problem(s)` : '\nall OK')
  process.exit(failed ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
