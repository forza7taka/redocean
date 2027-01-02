// Google Play と App Store の掲載用のスクリーンショットを撮る (#231・#289)
// 使い方: npm run build → npx vite preview --host 127.0.0.1 --port 4174 → node e2e/store-shots.cjs
//   STORE_BASE_URL: 開く URL (既定 http://127.0.0.1:4174)
//   STORE_OUT:      保存先 (既定は docs。その下の play-store/screenshots と app-store/screenshots に入れる)
//   引数で撮る端末を絞れる: node e2e/store-shots.cjs phone tablet-7 tablet-10 iphone iphone-69 ipad-13
//
// 写る人・投稿・アイコン・画像はすべて架空のもの。モック PDS は読み取りを公開 AppView (実在のデータ) に
// 中継するため、ここではモック PDS より先に page.route で横取りし、架空のデータだけを返す。
// 127.0.0.1・モック PDS・架空の画像のホスト以外への通信は止める (実在の画像や外部の API を読まない)。
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')
const { install } = require('./mock-pds.cjs')

const BASE = process.env.STORE_BASE_URL || 'http://127.0.0.1:4174'
const OUT = process.env.STORE_OUT || path.join(__dirname, '..', 'docs')
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

// 端末: Google Play の要件 (縦横比 9:16〜16:9、辺 320〜3840px、PNG) に合わせる
const DEVICES = {
  // 1080×1920
  phone: { width: 360, height: 640, scale: 3, mobile: true },
  // 1200×1920 (7 インチ・縦)
  'tablet-7': { width: 600, height: 960, scale: 2, mobile: true },
  // 2560×1600 (10 インチ・横。デッキ表示が列で並ぶ)
  'tablet-10': { width: 1280, height: 800, scale: 2, mobile: true },
  // App Store の要件の大きさに合わせる: 1206×2622 (iPhone 6.3 インチ)
  iphone: { store: 'app-store', width: 402, height: 874, scale: 3, mobile: true },
  // 1320×2868 (iPhone 6.9 インチ)
  'iphone-69': { store: 'app-store', width: 440, height: 956, scale: 3, mobile: true },
  // 2064×2752 (iPad 13 インチ)。デッキは列が並ぶ横向き (2752×2064) で撮る
  'ipad-13': { store: 'app-store', width: 1032, height: 1376, scale: 2, mobile: true, landscape: ['07-deck'] },
}
const LANGS = ['ja', 'en']

// ---------- 架空のデータ ----------
const IMG = 'https://images.store-shots.test'
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const BLOB = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'
// did:plc は 24 文字の base32
const did = (s) => 'did:plc:' + s.repeat(24).slice(0, 24)
const PEOPLE = {
  aoi: { did: did('aoi'), handle: 'aoi.example', displayName: 'Aoi', color: '#2f6fd6' },
  ren: { did: did('ren'), handle: 'ren.example', displayName: 'Ren', color: '#c2410c' },
  mio: { did: did('mio'), handle: 'mio.example', displayName: 'Mio', color: '#15803d' },
  haru: { did: did('haru'), handle: 'haru.example', displayName: 'Haru', color: '#7c3aed' },
  sora: { did: did('sora'), handle: 'sora.example', displayName: 'Sora', color: '#0e7490' },
  kai: { did: did('kai'), handle: 'kai.example', displayName: 'Kai', color: '#b91c1c' },
  feeds: { did: did('feeds'), handle: 'feeds.example', displayName: 'Feeds', color: '#a16207' },
}
const ME = PEOPLE.aoi
const byDid = Object.fromEntries(Object.values(PEOPLE).map((p) => [p.did, p]))
const byHandle = Object.fromEntries(Object.values(PEOPLE).map((p) => [p.handle, p]))
const find = (actor) => byDid[actor] || byHandle[actor]

const BIO = {
  ja: {
    aoi: '在宅で働いています。散歩と料理が好き。',
    ren: '朝の散歩と植物の写真。のんびり投稿します。',
    mio: 'パンとコーヒーの記録。',
    haru: '空と雲を撮っています。',
    sora: '本を読むのが好きです。',
    kai: '新しいアプリを試すのが趣味。',
    feeds: '',
  },
  en: {
    aoi: 'Working from home. I like walks and cooking.',
    ren: 'Morning walks and plant photos. Posting at my own pace.',
    mio: 'Notes on bread and coffee.',
    haru: 'I take pictures of the sky and clouds.',
    sora: 'I love reading books.',
    kai: 'I like trying out new apps.',
    feeds: '',
  },
}

// 画面の時計を固定し、日時の表示も毎回同じにする (春の日の昼)
const NOW = new Date('2026-04-12T12:30:00+09:00')
const ago = (min) => new Date(NOW.getTime() - min * 60e3).toISOString()
const avatar = (key) => `${IMG}/avatar/${key}.svg`
function basic(key) {
  const p = PEOPLE[key]
  return {
    did: p.did,
    handle: p.handle,
    displayName: p.displayName,
    avatar: avatar(key),
    viewer: {},
    labels: [],
    createdAt: ago(60 * 24 * 400),
  }
}
const keyOf = (p) => Object.keys(PEOPLE).find((k) => PEOPLE[k].did === p.did)
function detailed(key, lang) {
  const counts = {
    aoi: [128, 96, 342],
    ren: [1240, 310, 892],
    mio: [860, 402, 510],
    haru: [2210, 180, 1320],
    sora: [430, 288, 205],
    kai: [610, 520, 764],
    feeds: [10, 0, 0],
  }[key]
  return {
    ...basic(key),
    description: BIO[lang][key],
    banner: `${IMG}/banner/${key}.svg`,
    followersCount: counts[0],
    followsCount: counts[1],
    postsCount: counts[2],
    indexedAt: ago(60),
    associated: { lists: 0, feedgens: 0, starterPacks: 0, labeler: false },
    viewer: key === 'aoi' ? {} : { following: `at://${ME.did}/app.bsky.graph.follow/3kfollow${key}22` },
  }
}

// 本文中の #タグ に facet を付ける (byteStart / byteEnd は UTF-8 のバイト位置)
function facetsOf(text) {
  const facets = []
  for (const m of text.matchAll(/#[^\s#]+/g)) {
    const byteStart = Buffer.byteLength(text.slice(0, m.index))
    facets.push({
      index: { byteStart, byteEnd: byteStart + Buffer.byteLength(m[0]) },
      features: [{ $type: 'app.bsky.richtext.facet#tag', tag: m[0].slice(1) }],
    })
  }
  return facets.length ? facets : undefined
}

// 投稿の定義 (id は rkey。13 文字の TID 形式)
const POSTS = [
  {
    id: '3lstoreflowr2',
    by: 'ren',
    min: 12,
    counts: [3, 4, 28],
    image: { name: 'flowers', ratio: [4, 3] },
    ja: { text: '朝の散歩で見つけた小さな花。名前を調べたらハナニラでした。', alt: '道ばたに咲く薄紫の小さな花のイラスト' },
    en: {
      text: 'Found these tiny flowers on my morning walk. Looked them up: spring starflowers.',
      alt: 'Illustration of small pale purple flowers by the road',
    },
  },
  {
    id: '3lstorebread2',
    by: 'mio',
    min: 35,
    counts: [2, 1, 15],
    ja: { text: '駅前に新しくできたパン屋さん、クロワッサンがさくさくで最高でした。週末にまた行きたい。' },
    en: { text: 'The new bakery by the station has the flakiest croissants. Going back this weekend.' },
  },
  {
    id: '3lstoresky222',
    by: 'haru',
    min: 58,
    counts: [5, 12, 64],
    repostBy: 'ren',
    image: { name: 'sky', ratio: [16, 9] },
    ja: { text: '今日の空。雲の形がおもしろくて、しばらく見上げていました。 #空', alt: '青空に白い雲が浮かぶイラスト' },
    en: {
      text: 'Today’s sky. The clouds had such fun shapes that I kept looking up. #sky',
      alt: 'Illustration of white clouds in a blue sky',
    },
  },
  {
    id: '3lstorebook22',
    by: 'sora',
    min: 95,
    counts: [4, 0, 21],
    ja: { text: '読みかけの小説、あと 30 ページ。続きが気になって今夜は眠れなさそう。' },
    en: { text: '30 pages left in the novel I’m reading. I don’t think I’ll sleep until I finish it.' },
  },
  {
    id: '3lstoredeck22',
    by: 'kai',
    min: 140,
    counts: [6, 3, 40],
    ja: { text: 'redocean のデッキ表示、タイムラインと通知を並べて見られるのが便利。タブレットだと特にいい。' },
    en: { text: 'redocean’s deck view puts my timeline and notifications side by side. Great on a tablet.' },
  },
  {
    id: '3lstoreudon22',
    by: 'aoi',
    min: 200,
    counts: [2, 1, 12],
    ja: { text: '今日は在宅の日。お昼は温かいうどんにしました。午後もがんばろう。' },
    en: { text: 'Working from home today. Had a warm bowl of udon for lunch. On to the afternoon.' },
  },
  {
    id: '3lstoresea222',
    by: 'mio',
    min: 320,
    counts: [1, 6, 52],
    image: { name: 'sunset', ratio: [3, 2] },
    ja: { text: '#今日の一枚 夕方の海。風が気持ちよかった。', alt: '夕日が海に沈むイラスト' },
    en: { text: '#photooftheday The sea in the evening. The breeze felt so nice.', alt: 'Illustration of the sun setting over the sea' },
  },
]
// スレッドの返信 (本の投稿への返信)
const REPLIES = [
  {
    id: '3lstorerep1a2',
    by: 'mio',
    min: 80,
    counts: [1, 0, 6],
    ja: { text: 'わかります。終わりが近づくと、一気に読みたくなりますよね。' },
    en: { text: 'I know the feeling. The last chapters always pull you in.' },
  },
  {
    id: '3lstorerep2a2',
    by: 'aoi',
    min: 70,
    counts: [1, 0, 3],
    parent: '3lstorerep1a2',
    ja: { text: 'どんなお話ですか？ ちょうど次に読む本を探していました。' },
    en: { text: 'What is it about? I’m looking for my next book.' },
  },
  {
    id: '3lstorerep3a2',
    by: 'sora',
    min: 4,
    counts: [0, 0, 2],
    parent: '3lstorerep2a2',
    ja: { text: '港町が舞台のミステリーです。読み終わったら感想を書きますね。' },
    en: { text: 'A mystery set in a small harbor town. I’ll post my thoughts when I finish.' },
  },
  {
    id: '3lstorerep4a2',
    by: 'haru',
    min: 50,
    counts: [0, 0, 4],
    ja: { text: '明日がお休みなら、そのまま最後まで読んじゃいましょう。' },
    en: { text: 'If tomorrow is a day off, just read to the end.' },
  },
]
const FLOWER = POSTS[0].id
const THREAD_ROOT = POSTS[3]
const uriOf = (p) => `at://${PEOPLE[p.by].did}/app.bsky.feed.post/${p.id}`

function postView(p, lang) {
  const t = p[lang]
  const record = { $type: 'app.bsky.feed.post', text: t.text, createdAt: ago(p.min), langs: [lang] }
  const facets = facetsOf(t.text)
  if (facets) record.facets = facets
  let embed
  if (p.image) {
    const [w, h] = p.image.ratio
    record.embed = {
      $type: 'app.bsky.embed.images',
      images: [
        {
          alt: t.alt,
          image: { $type: 'blob', ref: { $link: BLOB }, mimeType: 'image/png', size: 1000 },
          aspectRatio: { width: w, height: h },
        },
      ],
    }
    embed = {
      $type: 'app.bsky.embed.images#view',
      images: [
        {
          thumb: `${IMG}/post/${p.image.name}.svg`,
          fullsize: `${IMG}/post/${p.image.name}.svg`,
          alt: t.alt,
          aspectRatio: { width: w, height: h },
        },
      ],
    }
  }
  const all = [...POSTS, ...REPLIES]
  if (REPLIES.includes(p)) {
    const root = { uri: uriOf(THREAD_ROOT), cid: CID }
    const parent = p.parent ? all.find((x) => x.id === p.parent) : THREAD_ROOT
    record.reply = { root, parent: { uri: uriOf(parent), cid: CID } }
  }
  const [replyCount, repostCount, likeCount] = p.counts
  return {
    uri: uriOf(p),
    cid: CID,
    author: basic(p.by),
    record,
    ...(embed ? { embed } : {}),
    replyCount,
    repostCount,
    likeCount,
    quoteCount: 0,
    bookmarkCount: 0,
    indexedAt: ago(p.min),
    viewer: p.id === FLOWER ? { like: `at://${ME.did}/app.bsky.feed.like/3lstorelike22` } : {},
    labels: [],
  }
}
function feedItem(p, lang) {
  const item = { post: postView(p, lang) }
  if (p.repostBy) item.reason = { $type: 'app.bsky.feed.defs#reasonRepost', by: basic(p.repostBy), indexedAt: ago(p.min - 10) }
  return item
}
const findPost = (uri) => [...POSTS, ...REPLIES].find((p) => uriOf(p) === uri)

function threadOf(uri, lang) {
  const p = findPost(uri) || THREAD_ROOT
  const node = (x) => ({
    $type: 'app.bsky.feed.defs#threadViewPost',
    post: postView(x, lang),
    replies: REPLIES.filter((r) => (r.parent || THREAD_ROOT.id) === x.id).map(node),
  })
  return node(p)
}

const NOTIFS = [
  { by: 'mio', reason: 'like', subject: '3lstoreudon22', min: 3 },
  { by: 'sora', reason: 'reply', post: '3lstorerep3a2', subject: '3lstorerep2a2', min: 4 },
  { by: 'kai', reason: 'repost', subject: '3lstoreudon22', min: 40 },
  { by: 'sora', reason: 'follow', min: 75 },
  { by: 'ren', reason: 'like', subject: '3lstoreudon22', min: 110 },
  { by: 'haru', reason: 'like', subject: '3lstorerep2a2', min: 65 },
]
function notifications(lang) {
  return NOTIFS.sort((a, b) => a.min - b.min).map((n, i) => {
    const author = { ...basic(n.by), viewer: {} }
    const subjectUri = n.subject ? uriOf([...POSTS, ...REPLIES].find((p) => p.id === n.subject)) : undefined
    let uri
    let record
    if (n.reason === 'reply') {
      const r = REPLIES.find((x) => x.id === n.post)
      uri = uriOf(r)
      record = postView(r, lang).record
    } else if (n.reason === 'follow') {
      uri = `at://${PEOPLE[n.by].did}/app.bsky.graph.follow/3lstorefol${i}22`
      record = { $type: 'app.bsky.graph.follow', subject: ME.did, createdAt: ago(n.min) }
    } else {
      const col = n.reason === 'like' ? 'app.bsky.feed.like' : 'app.bsky.feed.repost'
      uri = `at://${PEOPLE[n.by].did}/${col}/3lstore${n.reason.slice(0, 3)}${i}22`
      record = { $type: col, subject: { uri: subjectUri, cid: CID }, createdAt: ago(n.min) }
    }
    return {
      uri,
      cid: CID,
      author,
      reason: n.reason,
      ...(subjectUri ? { reasonSubject: subjectUri } : {}),
      record,
      isRead: n.min > 60,
      indexedAt: ago(n.min),
      labels: [],
    }
  })
}

const FEED_URI = `at://${PEOPLE.feeds.did}/app.bsky.feed.generator/photos`
const feedGenerator = (lang) => ({
  uri: FEED_URI,
  cid: CID,
  did: 'did:web:feeds.example',
  creator: basic('feeds'),
  displayName: lang === 'ja' ? '写真' : 'Photos',
  description: lang === 'ja' ? '画像つきの投稿を集めたフィード' : 'Posts with pictures',
  avatar: avatar('feeds'),
  likeCount: 120,
  indexedAt: ago(60 * 24 * 30),
  viewer: {},
  labels: [],
})

const TRENDS = {
  ja: ['桜', '新しいパン屋', '読書会', '夕焼け', '在宅勤務'],
  en: ['Cherry blossoms', 'New bakery', 'Book club', 'Sunset', 'Remote work'],
}

// ---------- 画像 (自作の SVG) ----------
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`
function avatarSvg(key) {
  const p = PEOPLE[key] || PEOPLE.aoi
  const letter = p.displayName[0]
  return svg(
    256,
    256,
    `<rect width="256" height="256" fill="${p.color}"/><text x="128" y="128" dy="0.35em" text-anchor="middle" font-family="Arial, sans-serif" font-size="128" font-weight="700" fill="#fff">${letter}</text>`,
  )
}
function bannerSvg(key) {
  const p = PEOPLE[key] || PEOPLE.aoi
  return svg(
    1500,
    500,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.color}"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs>` +
      `<rect width="1500" height="500" fill="url(#g)"/><circle cx="1250" cy="120" r="70" fill="#fff" opacity="0.5"/>` +
      `<path d="M0 420 Q 300 300 600 400 T 1200 380 T 1500 360 V500 H0 Z" fill="#fff" opacity="0.35"/>`,
  )
}
function postSvg(name) {
  if (name === 'flowers') {
    const flower = (x, y, s) =>
      `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 C 0 60, 10 120, 0 180" stroke="#4d7c0f" stroke-width="6" fill="none"/>` +
      [0, 1, 2, 3, 4, 5].map((i) => `<ellipse cx="0" cy="-34" rx="16" ry="34" fill="#c4b5fd" transform="rotate(${i * 60})"/>`).join('') +
      `<circle r="12" fill="#facc15"/></g>`
    return svg(
      800,
      600,
      `<rect width="800" height="600" fill="#ecfccb"/><rect y="430" width="800" height="170" fill="#a3a38a"/>` +
        flower(220, 300, 1.2) +
        flower(400, 250, 1.5) +
        flower(580, 320, 1.1) +
        flower(680, 360, 0.8),
    )
  }
  if (name === 'sky') {
    const cloud = (x, y, s) =>
      `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff"><circle cx="0" cy="0" r="50"/><circle cx="55" cy="-20" r="65"/><circle cx="120" cy="0" r="50"/><rect x="0" y="0" width="120" height="50"/></g>`
    return svg(
      1600,
      900,
      `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4ed8"/><stop offset="1" stop-color="#93c5fd"/></linearGradient></defs>` +
        `<rect width="1600" height="900" fill="url(#s)"/>` +
        cloud(250, 300, 1.6) +
        cloud(900, 200, 2.2) +
        cloud(1250, 560, 1.2) +
        `<rect y="820" width="1600" height="80" fill="#14532d"/>`,
    )
  }
  // sunset
  return svg(
    1200,
    800,
    `<defs><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c2d12"/><stop offset="0.6" stop-color="#fb923c"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs>` +
      `<rect width="1200" height="800" fill="url(#t)"/><circle cx="600" cy="470" r="110" fill="#fef3c7"/>` +
      `<rect y="480" width="1200" height="320" fill="#1e3a8a"/>` +
      [0, 1, 2, 3, 4]
        .map((i) => `<rect x="${470 - i * 20}" y="${510 + i * 50}" width="${260 + i * 40}" height="8" fill="#fde68a" opacity="0.7"/>`)
        .join(''),
  )
}

// ---------- 通信の横取り ----------
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (scope) => `${b64({ alg: 'HS256' })}.${b64({ scope, sub: ME.did, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`
const SESSION = {
  did: ME.did,
  handle: ME.handle,
  email: 'aoi@example.com',
  emailConfirmed: true,
  accessJwt: jwt('com.atproto.access'),
  refreshJwt: jwt('com.atproto.refresh'),
  active: true,
}
// モック PDS (e2e/mock-pds.cjs) にそのまま任せる API (どれも外部へ中継しない)
const PASS_TO_MOCK = new Set([
  'app.bsky.actor.putPreferences',
  'app.bsky.notification.updateSeen',
  'app.bsky.ageassurance.getConfig',
  'app.bsky.ageassurance.getState',
  'app.bsky.draft.getDrafts',
  'com.atproto.repo.putRecord',
  'com.atproto.repo.createRecord',
  'com.atproto.repo.deleteRecord',
  'com.atproto.repo.applyWrites',
  'com.atproto.server.getServiceAuth',
])

async function installFakeWorld(page, lang, unhandled) {
  // 先に登録したルートほど後に調べられる。モック PDS を入れてから、その上に架空のデータのルートを重ねる
  await install(page)
  // 127.0.0.1・モック PDS・架空の画像以外への通信は止める
  await page.route(
    (url) => !['127.0.0.1', 'mock.pds.test', 'images.store-shots.test'].includes(url.hostname),
    (route) => {
      unhandled.add('blocked ' + new URL(route.request().url()).host)
      return route.abort()
    },
  )
  await page.route(`${IMG}/**`, (route) => {
    const u = new URL(route.request().url())
    const [, kind, file] = u.pathname.split('/')
    const name = (file || '').replace(/\.svg$/, '')
    const body = kind === 'avatar' ? avatarSvg(name) : kind === 'banner' ? bannerSvg(name) : postSvg(name)
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body, headers: { 'access-control-allow-origin': '*' } })
  })
  await page.route('https://mock.pds.test/xrpc/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const nsid = url.pathname.split('/').pop()
    const q = (k) => url.searchParams.get(k)
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
        headers: { 'access-control-allow-origin': '*' },
      })
    if (req.method() === 'OPTIONS' || PASS_TO_MOCK.has(nsid)) return route.fallback()
    const timeline = () => POSTS.map((p) => feedItem(p, lang))
    switch (nsid) {
      case 'com.atproto.server.createSession':
      case 'com.atproto.server.getSession':
      case 'com.atproto.server.refreshSession':
        return json(SESSION)
      case 'com.atproto.server.deleteSession':
        return json({})
      case 'com.atproto.identity.resolveHandle': {
        const p = find(q('handle'))
        return p ? json({ did: p.did }) : json({ error: 'InvalidRequest', message: 'Unable to resolve handle' }, 400)
      }
      case 'app.bsky.actor.getPreferences':
        return json({
          preferences: [
            {
              $type: 'app.bsky.actor.defs#savedFeedsPrefV2',
              items: [
                { id: 'a1', type: 'timeline', value: 'following', pinned: true },
                { id: 'a2', type: 'feed', value: FEED_URI, pinned: true },
              ],
            },
            { $type: 'app.bsky.actor.defs#adultContentPref', enabled: false },
          ],
        })
      case 'app.bsky.labeler.getServices':
        return json({ views: [] })
      case 'app.bsky.feed.getFeedGenerators':
        return json({ feeds: [feedGenerator(lang)] })
      case 'app.bsky.feed.getFeedGenerator':
        return json({ view: feedGenerator(lang), isOnline: true, isValid: true })
      case 'app.bsky.feed.getTimeline':
        return json(q('cursor') ? { feed: [] } : { feed: timeline() })
      case 'app.bsky.feed.getFeed':
        return json(q('cursor') ? { feed: [] } : { feed: POSTS.filter((p) => p.image).map((p) => ({ post: postView(p, lang) })) })
      case 'app.bsky.feed.getAuthorFeed': {
        const p = find(q('actor'))
        if (q('cursor') || !p) return json({ feed: [] })
        const own = POSTS.filter((x) => PEOPLE[x.by].did === p.did)
        const filter = q('filter') || ''
        const list = filter.includes('media') ? own.filter((x) => x.image) : own
        // 投稿が少ない人には、リポストを足して一覧らしくする
        const items = list.map((x) => ({ post: postView(x, lang) }))
        if (!filter.includes('media') && !filter.includes('no_replies'))
          items.push(...POSTS.filter((x) => x.repostBy === keyOf(p)).map((x) => feedItem(x, lang)))
        return json({ feed: items.sort((a, b) => b.post.indexedAt.localeCompare(a.post.indexedAt)) })
      }
      case 'app.bsky.feed.getPostThread':
        return json({ thread: threadOf(q('uri'), lang) })
      case 'app.bsky.feed.getPosts': {
        const uris = url.searchParams.getAll('uris')
        return json({
          posts: uris
            .map(findPost)
            .filter(Boolean)
            .map((p) => postView(p, lang)),
        })
      }
      case 'app.bsky.feed.getActorLikes':
      case 'app.bsky.feed.getListFeed':
        return json({ feed: [] })
      case 'app.bsky.feed.getLikes':
        return json({ uri: q('uri'), likes: [] })
      case 'app.bsky.feed.getRepostedBy':
        return json({ uri: q('uri'), repostedBy: [] })
      case 'app.bsky.feed.getQuotes':
        return json({ uri: q('uri'), posts: [] })
      case 'app.bsky.feed.searchPosts': {
        const term = (q('q') || '').toLowerCase()
        const hits = [...POSTS, ...REPLIES].filter((p) => p[lang].text.toLowerCase().includes(term))
        return json(q('cursor') ? { posts: [] } : { posts: (hits.length ? hits : POSTS).map((p) => postView(p, lang)) })
      }
      case 'app.bsky.actor.getProfile': {
        const p = find(q('actor'))
        return p ? json(detailed(keyOf(p), lang)) : json({ error: 'InvalidRequest', message: 'Profile not found' }, 400)
      }
      case 'app.bsky.actor.getProfiles':
        return json({
          profiles: url.searchParams
            .getAll('actors')
            .map(find)
            .filter(Boolean)
            .map((p) => detailed(keyOf(p), lang)),
        })
      case 'app.bsky.actor.searchActors':
      case 'app.bsky.actor.searchActorsTypeahead':
        return json({ actors: ['ren', 'mio', 'haru', 'sora', 'kai'].map((k) => ({ ...basic(k), description: BIO[lang][k] })) })
      case 'app.bsky.actor.getSuggestions':
        return json({ actors: ['sora', 'kai'].map((k) => ({ ...basic(k), description: BIO[lang][k] })) })
      case 'app.bsky.unspecced.getTrends':
        return json({
          trends: TRENDS[lang].map((t, i) => ({
            topic: t,
            displayName: t,
            link: `/search?q=${encodeURIComponent(t)}`,
            startedAt: ago(30 + i * 20),
            postCount: 1200 - i * 180,
            status: i === 0 ? 'hot' : undefined,
            actors: [],
          })),
        })
      case 'app.bsky.unspecced.getTrendingTopics':
        return json({ topics: TRENDS[lang].map((t) => ({ topic: t, link: `/search?q=${encodeURIComponent(t)}` })), suggested: [] })
      case 'app.bsky.notification.listNotifications': {
        if (q('cursor')) return json({ notifications: [] })
        const reasons = url.searchParams.getAll('reasons')
        const list = notifications(lang)
        return json({ notifications: reasons.length ? list.filter((n) => reasons.includes(n.reason)) : list, seenAt: ago(60) })
      }
      case 'app.bsky.notification.getUnreadCount':
        return json({ count: notifications(lang).filter((n) => !n.isRead).length })
      case 'app.bsky.graph.getFollows':
      case 'app.bsky.graph.getFollowers': {
        const subject = find(q('actor')) || ME
        const list = ['ren', 'mio', 'haru', 'sora', 'kai'].filter((k) => PEOPLE[k].did !== subject.did).map(basic)
        return json(
          nsid.endsWith('Follows')
            ? { subject: basic(keyOf(subject)), follows: list }
            : { subject: basic(keyOf(subject)), followers: list },
        )
      }
      case 'app.bsky.graph.getKnownFollowers':
        return json({ subject: basic('ren'), followers: [basic('mio'), basic('haru')] })
      case 'app.bsky.graph.getSuggestedFollowsByActor':
        return json({ suggestions: [] })
      case 'app.bsky.graph.getLists':
      case 'app.bsky.graph.getListMutes':
      case 'app.bsky.graph.getListBlocks':
        return json({ lists: [] })
      case 'app.bsky.graph.getListsWithMembership':
        return json({ listsWithMembership: [] })
      case 'app.bsky.graph.getActorStarterPacks':
        return json({ starterPacks: [] })
      case 'app.bsky.graph.getMutes':
        return json({ mutes: [] })
      case 'app.bsky.graph.getBlocks':
        return json({ blocks: [] })
      case 'app.bsky.feed.getActorFeeds':
        return json({ feeds: [] })
      case 'app.bsky.feed.getSuggestedFeeds':
      case 'app.bsky.unspecced.getPopularFeedGenerators':
        return json({ feeds: [feedGenerator(lang)] })
      case 'app.bsky.bookmark.getBookmarks':
        return json({ bookmarks: [] })
      case 'chat.bsky.convo.getUnreadCounts':
        return json({ unreadAcceptedConvos: 1, unreadRequestConvos: 0 })
      case 'chat.bsky.convo.listConvos':
        return json({ convos: [] })
      case 'chat.bsky.convo.getLog':
        return json({ logs: [] })
      case 'com.atproto.repo.getRecord':
      case 'com.atproto.space.listSpaces':
        return nsid.endsWith('listSpaces') ? json({ spaces: [] }) : json({ error: 'RecordNotFound', message: 'not found' }, 400)
      case 'com.atproto.repo.listRecords':
        return json({ records: [] })
    }
    // ここにない API は実在のデータに中継させない (知らない API は空の応答)。一覧を最後に出す
    unhandled.add(nsid)
    // 書き込みも空の応答にする (mock-pds.cjs に渡すと、知らない API を Node 側で公開の AppView に中継するため)
    if (req.method() === 'POST') return json({})
    return json({ error: 'MethodNotImplemented', message: `store-shots: ${nsid}` }, 501)
  })
  // DID の解決 (plc.directory) も架空の文書を返す
  await page.route('https://plc.directory/**', (route) => {
    const d = decodeURIComponent(new URL(route.request().url()).pathname.slice(1))
    const p = byDid[d]
    if (!p) return route.abort()
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        id: d,
        alsoKnownAs: [`at://${p.handle}`],
        service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://mock.pds.test' }],
      }),
    })
  })
}

// ---------- 撮影 ----------
async function login(page) {
  // ビルドし直している途中などで開けないことがあるため、数回やり直す
  for (let i = 0; ; i++) {
    try {
      await page.goto(BASE + '/')
      await page.getByLabel('ハンドルまたはメールアドレス').fill(ME.handle, { timeout: 15000 })
      break
    } catch (e) {
      if (i >= 2) throw e
      await page.waitForTimeout(3000)
    }
  }
  await page.getByLabel('アプリパスワード').fill('abcd-efgh-ijkl-mnop')
  await page.getByText('詳細設定（独自サーバ）').click()
  await page.getByRole('combobox', { name: 'サーバ（PDS）' }).fill('https://mock.pds.test')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await page.waitForURL('**/home')
}

async function setLocale(page, code) {
  await page.evaluate((c) => {
    const raw = localStorage.getItem('redocean-settings')
    const s = raw ? JSON.parse(raw) : {}
    s.locale = c
    localStorage.setItem('redocean-settings', JSON.stringify(s))
  }, code)
}

// 読み込み中の表示が消えるまで待つ
async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page
    .waitForFunction(
      () => {
        const busy = document.querySelectorAll('.v-progress-circular, .v-progress-linear--active, .v-skeleton-loader, [aria-busy="true"]')
        return [...busy].every((el) => !(el.offsetWidth || el.offsetHeight))
      },
      null,
      { timeout: 10000 },
    )
    .catch(() => {})
  // 画像の読み込みと表示のアニメーションを待つ
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(800)
}

async function audit(page) {
  await page.addScriptTag({ content: axeSrc })
  return page.evaluate(async () =>
    // eslint-disable-next-line no-undef
    (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
      (v) => `${v.impact} ${v.id} x${v.nodes.length} ${v.nodes[0]?.target.join(' ')}`,
    ),
  )
}

// 画面ごとの撮り方。open で開き、prepare で操作してから撮る
const threadUri = encodeURIComponent(uriOf(THREAD_ROOT))
const SHOTS = [
  { name: '01-home', open: '/home' },
  { name: '02-thread', open: `/thread/${threadUri}` },
  {
    name: '03-compose',
    open: '/post',
    prepare: async (page, lang) => {
      const box = page.locator('textarea').first()
      await box.fill(
        lang === 'ja'
          ? '週末は川沿いを歩いてきます。おすすめのカフェがあったら教えてください。'
          : 'Going for a walk along the river this weekend. Any cafe recommendations?',
      )
      await box.blur()
    },
  },
  { name: '04-notifications', open: '/notification' },
  { name: '05-profile', open: '/profile/ren.example' },
  // 検索語を入れる前の画面 (トレンド) を撮る
  { name: '06-search', open: '/search' },
  // デッキは列が並ぶタブレットだけ (スマートフォンでは 1 列ずつのタブになり、ホームと見分けにくい)
  {
    name: '07-deck',
    open: '/deck',
    devices: ['tablet-7', 'tablet-10', 'ipad-13'],
    // 列: Following・通知・写真フィードの画像ギャラリー (この端末の設定 settings.deck に入れておく)
    before: (page) =>
      page.evaluate(
        ({ me, feed }) => {
          const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
          s.deck = {
            ...(s.deck || {}),
            [me]: [
              { id: 'c1', type: 'timeline', width: 'narrow' },
              { id: 'c2', type: 'notifications', width: 'narrow' },
              { id: 'c3', type: 'media', width: 'narrow', uri: feed },
            ],
          }
          localStorage.setItem('redocean-settings', JSON.stringify(s))
        },
        { me: ME.did, feed: FEED_URI },
      ),
  },
  {
    name: '08-settings',
    open: '/settings',
    // オン / オフの違いが分かるよう、1 つ (スレッドの通知ミュート) をオフにしておく。
    // 画面で押すと押した跡 (ホバー・波紋) が写るため、保存された設定を書き換える
    before: (page) =>
      page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('redocean-settings') || '{}')
        s.features = { ...(s.features || {}), threadMute: false }
        localStorage.setItem('redocean-settings', JSON.stringify(s))
      }),
    prepare: async (page) => {
      const section = page.locator('.settings-section').nth(2)
      // 機能のオン / オフの見出しを画面の上に出す
      await section.evaluate((el) => {
        const header = document.querySelector('header.v-app-bar, .v-toolbar')
        const offset = header ? header.getBoundingClientRect().height : 0
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset - 8, behavior: 'instant' })
      })
    },
  },
]

;(async () => {
  const only = process.argv.slice(2)
  const unknown = only.filter((a) => !DEVICES[a])
  if (unknown.length) throw new Error(`知らない端末: ${unknown.join(', ')} (使えるもの: ${Object.keys(DEVICES).join(', ')})`)
  const devices = only.length ? only : Object.keys(DEVICES)
  const browser = await chromium.launch()
  const problems = []
  const unhandled = new Set()
  for (const device of devices) {
    const d = DEVICES[device]
    for (const lang of LANGS) {
      const ctx = await browser.newContext({
        bypassCSP: true,
        viewport: { width: d.width, height: d.height },
        deviceScaleFactor: d.scale,
        locale: 'ja-JP',
        timezoneId: 'Asia/Tokyo',
        isMobile: d.mobile,
        hasTouch: d.mobile,
        colorScheme: 'light',
        serviceWorkers: 'block',
      })
      await ctx.clock.setFixedTime(NOW)
      const page = await ctx.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await installFakeWorld(page, lang, unhandled)
      await login(page)
      await setLocale(page, lang)
      const dir = path.join(OUT, d.store ?? 'play-store', 'screenshots', device, lang)
      fs.mkdirSync(dir, { recursive: true })
      for (const s of SHOTS) {
        if (s.devices && !s.devices.includes(device)) continue
        const target = typeof s.open === 'function' ? s.open(lang) : s.open
        const turned = d.landscape?.includes(s.name)
        await page.setViewportSize(turned ? { width: d.height, height: d.width } : { width: d.width, height: d.height })
        if (s.before) await s.before(page)
        await page.goto(BASE + target)
        await settle(page)
        if (s.prepare) {
          await s.prepare(page, lang)
          await settle(page)
        }
        const violations = await audit(page)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
        // 読み込み中・エラーの表示が残っていないか
        const leftovers = await page.evaluate(() => {
          const visible = (el) => !!(el.offsetWidth || el.offsetHeight)
          const out = []
          if ([...document.querySelectorAll('.v-progress-circular, .v-skeleton-loader')].some(visible)) out.push('loading')
          if ([...document.querySelectorAll('.v-alert--type-error, .v-alert.text-error, .v-snackbar__wrapper')].some(visible))
            out.push('error/snackbar')
          return out
        })
        const file = path.join(dir, `${s.name}.png`)
        await page.screenshot({ path: file })
        const ok = !violations.length && !overflow && !leftovers.length
        if (!ok) problems.push(`${device}/${lang}/${s.name}`)
        console.log(
          `${ok ? 'OK ' : 'NG '} ${device} ${lang} ${s.name} -> ${path.relative(process.cwd(), file)}`,
          violations.length ? violations : '',
          overflow ? 'horizontal-overflow' : '',
          leftovers.length ? leftovers : '',
        )
      }
      if (errors.length) {
        problems.push(`${device}/${lang} page errors`)
        console.log(`NG  ${device} ${lang} page errors:`, errors)
      }
      await ctx.close()
    }
  }
  await browser.close()
  if (unhandled.size) console.log('\n架空のデータを返していない API・止めた通信:', [...unhandled].sort().join(', '))
  console.log(
    problems.length
      ? `\n${problems.length} problem(s): ${problems.join(', ')}`
      : '\nall OK — 画像を開いて、崩れ・実在のデータ・エラーの表示がないか目で確認すること',
  )
  process.exit(problems.length ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
