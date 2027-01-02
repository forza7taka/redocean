// モック PDS: 認証系は偽データ、読み取り系は public.api.bsky.app に中継、外の画像は単色の画像で返す
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (scope, sub = 'did:plc:z72i7hdynmk6r22z27h6tvur') => `${b64({ alg: 'HS256' })}.${b64({ scope, sub, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`
const ME = 'did:plc:z72i7hdynmk6r22z27h6tvur'
const session = { did: ME, handle: 'bsky.app', email: 'x@example.com', accessJwt: jwt('com.atproto.access'), refreshJwt: jwt('com.atproto.refresh'), active: true }
// 2 つ目のアカウント (atproto.com)。複数アカウントの E2E (#106・#177・#103) で使う
const SECOND = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'
const sessions = {
  [ME]: session,
  [SECOND]: { did: SECOND, handle: 'atproto.com', email: 'y@example.com', accessJwt: jwt('com.atproto.access', SECOND), refreshJwt: jwt('com.atproto.refresh', SECOND), active: true },
}
// 複数アカウントの E2E 用の状態
const multi = {
  /** セッションを失効させたアカウント (どの API も ExpiredToken を返す) */
  expired: new Set(),
  /** 通知の取得を失敗させるアカウント */
  notificationFail: new Set(),
  /** アカウントごとの通知 (自分 (bsky.app) は notifications) */
  notifications: { [SECOND]: [] },
  /** アカウントごとの未読数 */
  unread: { [ME]: 3, [SECOND]: 5 },
  /** アカウントごとに getPosts の viewer を上書きする (DID -> 投稿 URI -> viewer) */
  postViewers: {},
  /** 書き込みの記録 (どのアカウントで行ったか) */
  writes: [],
  /** 応答を遅らせるアカウント (ミリ秒) */
  delay: {},
  /** updateSeen で未読数を 0 にする */
  resetUnreadOnSeen: false,
  /** アカウントごとに getPosts の投稿の一部 (ラベル・本文など) を上書きする (DID -> 投稿 URI -> 上書き) */
  postPatches: {},
}
/** リクエストの Authorization からアカウントの DID を読む (なければ自分) */
function callerOf(req) {
  const auth = req.headers()['authorization'] || ''
  const token = auth.replace(/^Bearer\s+/i, '')
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64url').toString())
    if (typeof payload.sub === 'string') return payload.sub
  } catch {
    // 読めないときは自分
  }
  return ME
}
const posted = []
const calls = []
const drafts = []
const bookmarks = []
const proxies = new Set()
const records = {}
// プロフィールのリンク (app.bsky.actor.link): rkey -> レコード (#93)
const linkRecords = {}
// ブロック (app.bsky.graph.block): rkey -> 相手の DID。getProfile の viewer.blocking に反映する (#107)
const blockRecords = {}
// 通知 (listNotifications が返すもの。E2E で必要なときだけ入れる)
const notifications = []
/**
 * スペース (#217〜#221): 参照 (at:space/<持ち主>/<種類>/<skey>) -> { policy, members, repos }。
 * repos は 書いた人の DID -> コレクション -> rkey -> レコード。
 * 権限の確かめは簡略化している (持ち主・メンバーかどうかだけ)。credential の受け渡しは #220・#221 で足す
 */
const spaces = {}
/** true にすると、スペースに対応していない古い PDS のように振る舞う (MethodNotImplemented) */
const spaceOptions = {
  unsupported: false,
  scopeMissing: false,
  /** true にすると、自分 (bsky.app) と 2 つ目のアカウントの DID の PDS をこのモックにする (plc.directory を返す。#220・#221) */
  resolveDids: false,
  /** 署名つきの読み取りの記録 (#220・#221) */
  signedReads: [],
}
// 次の投稿 (app.bsky.feed.post の createRecord) を失敗させる回数
const failNextPost = { count: 0 }
const B32 = '234567abcdefghijklmnopqrstuvwxyz'
let tidSeq = 0
const nextTid = () => { const n = tidSeq++; return '3mlinkaaaa' + B32[(n >> 10) & 31] + B32[(n >> 5) & 31] + B32[n & 31] }
// 年齢確認 (#92): 英国全体・米国の一部の州・オーストラリアで必要とする設定。状態は begin で pending になる
const ageAssurance = {
  config: {
    regions: [
      { countryCode: 'GB', minAccessAge: 13, rules: [
        { $type: 'app.bsky.ageassurance.defs#configRegionRuleIfAssuredOverAge', age: 18, access: 'full' },
        { $type: 'app.bsky.ageassurance.defs#configRegionRuleDefault', access: 'safe' },
      ] },
      { countryCode: 'US', regionCode: 'TN', minAccessAge: 13, rules: [
        { $type: 'app.bsky.ageassurance.defs#configRegionRuleIfAssuredOverAge', age: 18, access: 'full' },
        { $type: 'app.bsky.ageassurance.defs#configRegionRuleDefault', access: 'safe' },
      ] },
      { countryCode: 'AU', minAccessAge: 16, platforms: ['ios', 'android'], rules: [
        { $type: 'app.bsky.ageassurance.defs#configRegionRuleDefault', access: 'none' },
      ] },
    ],
  },
  state: { status: 'unknown', access: 'unknown' },
}
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const state = { preferences: null }
const ALICE = { did: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', handle: 'atproto.com', displayName: 'AT Protocol' }
const ME_P = { did: 'did:plc:z72i7hdynmk6r22z27h6tvur', handle: 'bsky.app', displayName: 'Bluesky' }
const now = () => new Date().toISOString()
// 他の人 (atproto.com) が作り、自分 (bsky.app) をメンバーに入れたスターターパック (#121)
const ALICE_FULL = { ...ALICE, indexedAt: '2024-01-01T00:00:00.000Z', viewer: {}, labels: [] }
const MOCK_LIST = `at://${ALICE.did}/app.bsky.graph.list/3kmocklist222`
const MOCK_PACK = { uri: `at://${ALICE.did}/app.bsky.graph.starterpack/3kmockpack222`, rkey: '3kmockpack222' }
// 公開の表示から外してもらうレコード (app.bsky.graph.referencelistoptout): リストの URI -> レコードの URI
const optOuts = {}
function mockListView() {
  const viewer = optOuts[MOCK_LIST] ? { referenceListOptOut: optOuts[MOCK_LIST] } : {}
  return { uri: MOCK_LIST, cid: CID, creator: ALICE_FULL, name: 'redocean テスト用パック', purpose: 'app.bsky.graph.defs#referencelist', listItemCount: 2, indexedAt: '2024-01-01T00:00:00.000Z', viewer, labels: [] }
}
function mockPackView() {
  return {
    uri: MOCK_PACK.uri, cid: CID, creator: ALICE_FULL, indexedAt: '2024-01-01T00:00:00.000Z', labels: [],
    record: { $type: 'app.bsky.graph.starterpack', name: 'redocean テスト用パック', description: 'E2E 用のスターターパック', list: MOCK_LIST, createdAt: '2024-01-01T00:00:00.000Z' },
    list: mockListView(), listItemsSample: [], feeds: [], joinedAllTimeCount: 0, joinedWeekCount: 0,
  }
}
const chat = {
  convos: [
    { id: 'c1', rev: '1', members: [ME_P, ALICE], muted: false, status: 'accepted', unreadCount: 2, kind: { $type: 'chat.bsky.convo.defs#directConvo' } },
    { id: 'g1', rev: '1', ownerDid: ME_P.did, members: [{ ...ME_P, kind: { $type: 'chat.bsky.actor.defs#groupConvoMember', role: 'owner' } }, ALICE, { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys', handle: 'why.bsky.team', displayName: 'Paul' }], muted: false, status: 'accepted', unreadCount: 0,
      kind: { $type: 'chat.bsky.convo.defs#groupConvo', createdAt: now(), lockStatus: 'unlocked', lockStatusModerationOverride: false, memberCount: 3, memberLimit: 100, name: 'redocean 開発' } },
  ],
  requests: [ { id: 'r1', rev: '1', members: [ME_P, { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys', handle: 'why.bsky.team', displayName: 'Paul' }], muted: false, status: 'request', unreadCount: 1, kind: { $type: 'chat.bsky.convo.defs#directConvo' } } ],
  messages: {
    c1: [
      { $type: 'chat.bsky.convo.defs#messageView', id: 'm1', rev: '1', text: 'こんにちは！', sender: { did: ALICE.did }, sentAt: new Date(Date.now() - 3600e3).toISOString() },
      // #178: 返信 (読み込んだメッセージへ・削除されたメッセージへ・読み込んでいない古いメッセージへ)
      { $type: 'chat.bsky.convo.defs#messageView', id: 'm3', rev: '3', text: 'こんにちは、元気です', sender: { did: ME_P.did }, sentAt: new Date(Date.now() - 3000e3).toISOString(),
        replyTo: { $type: 'chat.bsky.convo.defs#messageView', id: 'm1', rev: '1', text: 'こんにちは！', sender: { did: ALICE.did }, sentAt: new Date(Date.now() - 3600e3).toISOString() } },
      { $type: 'chat.bsky.convo.defs#deletedMessageView', id: 'md1', rev: '4', sender: { did: ME_P.did }, sentAt: new Date(Date.now() - 2400e3).toISOString() },
      { $type: 'chat.bsky.convo.defs#messageView', id: 'm4', rev: '5', text: '消えちゃった？', sender: { did: ALICE.did }, sentAt: new Date(Date.now() - 1800e3).toISOString(),
        replyTo: { $type: 'chat.bsky.convo.defs#deletedMessageView', id: 'md1', rev: '4', sender: { did: ME_P.did }, sentAt: new Date(Date.now() - 2400e3).toISOString() } },
      { $type: 'chat.bsky.convo.defs#messageView', id: 'm5', rev: '6', text: '前に話していた件です', sender: { did: ALICE.did }, sentAt: new Date(Date.now() - 1200e3).toISOString(),
        replyTo: { $type: 'chat.bsky.convo.defs#messageView', id: 'm-old', rev: '0', text: 'ずっと前のメッセージ', sender: { did: ME_P.did }, sentAt: new Date(Date.now() - 90 * 86400e3).toISOString() } },
      { $type: 'chat.bsky.convo.defs#messageView', id: 'm2', rev: '2', text: 'redocean で DM できるようになった？', sender: { did: ALICE.did }, sentAt: new Date(Date.now() - 600e3).toISOString(), reactions: [{ value: '👍', sender: { did: ME_P.did }, createdAt: now() }] },
    ],
    g1: [
      // #178: 参加する前のメッセージへの返信
      { $type: 'chat.bsky.convo.defs#messageView', id: 'gm1', rev: '1', text: 'その件はこうしましょう', sender: { did: ALICE.did }, sentAt: now(), replyTo: { $type: 'chat.bsky.convo.defs#messageBeforeUserJoinedGroupView' } },
      { $type: 'chat.bsky.convo.defs#systemMessageView', id: 's1', rev: '1', sentAt: now(), data: { $type: 'chat.bsky.convo.defs#systemMessageDataMemberJoin', member: { did: ALICE.did }, role: 'standard' } } ],
    // #97: フォローしていない相手 (Paul) から画像入りの投稿の埋め込み
    r1: [ { $type: 'chat.bsky.convo.defs#messageView', id: 'm9', rev: '1', text: 'はじめまして', sender: { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys' }, sentAt: now() },
      { $type: 'chat.bsky.convo.defs#messageView', id: 'm10', rev: '2', text: 'これ見て', embed: { $type: 'app.bsky.embed.record#view', record: { $type: 'app.bsky.embed.record#viewRecord', uri: 'at://did:plc:vpkhqolt662uhesyj6nxm7ys/app.bsky.feed.post/3lembedimg0000', cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm', author: { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys', handle: 'why.bsky.team', displayName: 'Paul' }, value: { $type: 'app.bsky.feed.post', text: '画像つきの投稿', createdAt: now() }, indexedAt: now(), embeds: [{ $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:vpkhqolt662uhesyj6nxm7ys/bafkreia@jpeg', fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:vpkhqolt662uhesyj6nxm7ys/bafkreia@jpeg', alt: '画像', aspectRatio: { width: 4, height: 3 } }] }] } }, sender: { did: 'did:plc:vpkhqolt662uhesyj6nxm7ys' }, sentAt: now() } ],
  },
  // 次の呼び出しを失敗させる回数 (nsid の末尾 -> 回数)・応答を遅らせる時間 (nsid の末尾 -> ミリ秒)
  failNext: {},
  failWith: {},
  // true のとき、addMembers は誰も追加せず addedMembers: [] を返す (すでに参加・招待中の扱い)
  emptyAdd: false,
  delay: {},
  // 古いページ (convoId -> メッセージ)。E2E で必要なときだけ入れる
  older: {},
}
/** 本物の API への中継。返ってこないとログインなどが終わらなくなるため、5 秒で打ち切って 3 回まで試し、起きたことを書き出す (議事録 91) */
async function relay(url, init) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(5000) })
      return new Response(await r.arrayBuffer(), { status: r.status })
    } catch (e) {
      console.error(`中継の失敗 ${i} 回目: ${new URL(url).pathname} ${e.name}`)
      if (i === 3) throw e
    }
  }
}
// 外の画像 (cdn.bsky.app など) の代わりに返す 64×64 の単色の PNG
const IMAGE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAT0lEQVR42u3PQQkAAAgEsGtuFKNYzQi+hcEKLNXzWgQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQELgtW4NG0yHW8sQAAAABJRU5ErkJggg==', 'base64')
async function install(page, { log = [] } = {}) {
  // 画像を本物のサーバーへ取りに行くと、1 枚止まるだけで page.goto が時間切れになるため (議事録 91)
  await page.route(/^https:\/\//, (route) =>
    route.request().resourceType() === 'image'
      ? route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: IMAGE })
      : route.fallback(),
  )
  // DID から PDS を引く (他の人のスペースを読むとき)。resolveDids のときだけ、自分たちの PDS をこのモックにする
  await page.route('https://plc.directory/**', async (route) => {
    const did = decodeURIComponent(new URL(route.request().url()).pathname.slice(1))
    if (!spaceOptions.resolveDids || !sessions[did]) return route.fallback()
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ id: did, service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://mock.pds.test' }] }),
    })
  })
  await page.route('https://mock.pds.test/xrpc/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const nsid = url.pathname.split('/').pop()
    log.push(`${req.method()} ${nsid}`)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    const caller = callerOf(req)
    if (multi.delay[caller]) await new Promise((r) => setTimeout(r, multi.delay[caller]))
    if (nsid !== 'com.atproto.server.createSession' && multi.expired.has(caller)) return json({ error: 'ExpiredToken', message: 'Token has expired' }, 400)
    if (req.method() === 'POST' && !['com.atproto.server.createSession', 'com.atproto.server.refreshSession'].includes(nsid)) {
      multi.writes.push({ caller, nsid, body: (() => { try { return JSON.parse(req.postData() || '{}') } catch { return {} } })() })
    }
    switch (nsid) {
      case 'com.atproto.server.createSession': {
        const body = JSON.parse(req.postData() || '{}')
        return json(body.identifier === 'atproto.com' ? sessions[SECOND] : session)
      }
      case 'com.atproto.server.getSession':
      case 'com.atproto.server.refreshSession':
        return json(sessions[caller] || session)
      case 'com.atproto.server.deleteSession':
        return json({})
      case 'app.bsky.actor.getPreferences':
        // putPreferences で保存したものがあればそれを返す (ラベラーの購読など)
        if (state.preferences) return json({ preferences: state.preferences })
        return json({ preferences: [
          { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items: [
            { id: 'a1', type: 'timeline', value: 'following', pinned: true },
            { id: 'a2', type: 'feed', value: 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot', pinned: true },
          ] },
          { $type: 'app.bsky.actor.defs#mutedWordsPref', items: [{ id: 'm1', value: 'muteme', targets: ['content', 'tag'], actorTarget: 'all' }] },
          { $type: 'app.bsky.actor.defs#adultContentPref', enabled: false },
        ] })
      case 'app.bsky.actor.putPreferences': {
        const body = JSON.parse(req.postData() || '{}')
        calls.push({ nsid, body })
        state.preferences = body.preferences
        return json({})
      }
      // リスト・ミュート (#38・#67)
      case 'app.bsky.graph.muteActor':
      case 'app.bsky.graph.unmuteActor':
      case 'app.bsky.graph.muteActorList':
      case 'app.bsky.graph.unmuteActorList': {
        const body = JSON.parse(req.postData() || '{}'); calls.push({ nsid, body }); return json({})
      }
      case 'app.bsky.graph.getListMutes':
      case 'app.bsky.graph.getListBlocks':
        return json({ lists: [] })
      case 'app.bsky.graph.getListsWithMembership': {
        // 認証が必要な API のため、自分のリストを公開 AppView から取り、メンバーではない扱いで返す
        const r = await relay(`https://public.api.bsky.app/xrpc/app.bsky.graph.getLists?actor=${ME}&limit=50&purposes=curatelist&purposes=modlist`)
        const { lists = [] } = await r.json()
        return json({ listsWithMembership: lists.map((list) => ({ list })) })
      }
      case 'app.bsky.notification.getUnreadCount':
        if (multi.notificationFail.has(caller)) return json({ error: 'InternalServerError', message: 'mock failure' }, 500)
        return json({ count: multi.unread[caller] ?? 0 })
      case 'app.bsky.notification.updateSeen':
        // 複数アカウントの E2E では、既読にしたアカウントの未読数を 0 にする (ほかの E2E の未読数は変えない)
        if (multi.resetUnreadOnSeen) multi.unread[caller] = 0
        return json({})
      case 'chat.bsky.convo.getUnreadCounts':
        proxies.add(req.headers()['atproto-proxy'])
        return json({ unreadAcceptedConvos: chat.convos.filter((c) => c.unreadCount).length, unreadRequestConvos: chat.requests.length })
      case 'chat.bsky.convo.listConvos': {
        proxies.add(req.headers()['atproto-proxy'])
        const list = url.searchParams.get('status') === 'request' ? chat.requests : chat.convos
        return json({ convos: list.map((c) => ({ ...c, lastMessage: (chat.messages[c.id] || []).slice(-1)[0] })) })
      }
      case 'chat.bsky.convo.getConvo': {
        const id = url.searchParams.get('convoId')
        return json({ convo: [...chat.convos, ...chat.requests].find((c) => c.id === id) })
      }
      case 'chat.bsky.convo.getMessages': {
        // chat.older[convoId] があれば、最初のページに cursor を付け、cursor 付きで古いメッセージを返す
        const cid = url.searchParams.get('convoId')
        if (url.searchParams.get('cursor')) {
          calls.push({ nsid, body: { convoId: cid, cursor: url.searchParams.get('cursor') } })
          if (chat.delay.getMessages) await new Promise((r) => setTimeout(r, chat.delay.getMessages))
          if (chat.failNext.getMessages > 0) { chat.failNext.getMessages--; return json({ error: 'InternalServerError', message: 'mock failure' }, 500) }
          return json({ messages: [...(chat.older[cid] || [])].reverse() })
        }
        return json({ messages: [...(chat.messages[cid] || [])].reverse(), ...(chat.older[cid] ? { cursor: 'older' } : {}) })
      }
      case 'chat.bsky.convo.updateRead': {
        const body = JSON.parse(req.postData()); const c = [...chat.convos, ...chat.requests].find((x) => x.id === body.convoId); c.unreadCount = 0
        calls.push({ nsid, body }); return json({ convo: c })
      }
      case 'chat.bsky.convo.sendMessage': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        if (chat.delay.sendMessage) await new Promise((r) => setTimeout(r, chat.delay.sendMessage))
        if (chat.failNext.sendMessage > 0) { chat.failNext.sendMessage--; return json({ error: 'InternalServerError', message: 'mock failure' }, 500) }
        const list = (chat.messages[body.convoId] ||= [])
        let replyTo
        if (body.message.replyTo) {
          // 返信先は同じ会話の、削除されていないメッセージでなければならない (lexicon の ReplyTargetNotFound)
          const parent = list.find((x) => x.id === body.message.replyTo.messageId && x.$type === 'chat.bsky.convo.defs#messageView')
          if (!parent) return json({ error: 'ReplyTargetNotFound', message: 'reply target not found' }, 400)
          const { replyTo: _r, reactions: _x, ...p } = parent
          replyTo = p
        }
        const m = { $type: 'chat.bsky.convo.defs#messageView', id: 'n' + Date.now(), rev: String(Date.now()), text: body.message.text, facets: body.message.facets, sender: { did: ME_P.did }, sentAt: now(), ...(replyTo ? { replyTo } : {}) }
        list.push(m)
        const { $type, ...view } = m
        return json(view)
      }
      case 'chat.bsky.convo.deleteMessageForSelf': {
        // 自分の画面からだけ消す (サーバ上のメッセージは残す)
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        return json({ id: body.messageId, rev: String(Date.now()), sender: { did: ME_P.did }, sentAt: now() })
      }
      case 'chat.bsky.convo.addReaction': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        const m = chat.messages[body.convoId].find((x) => x.id === body.messageId)
        m.reactions = [...(m.reactions || []), { value: body.value, sender: { did: ME_P.did }, createdAt: now() }]
        const { $type, ...view } = m
        return json({ message: view })
      }
      case 'chat.bsky.convo.lockConvo': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        const c = chat.convos.find((x) => x.id === body.convoId)
        if (!c) return json({ error: 'InvalidConvo', message: 'not found' }, 400)
        if (c.kind.lockStatus !== 'unlocked') return json({ error: 'ConvoLocked', message: 'already locked' }, 400)
        c.kind = { ...c.kind, lockStatus: 'locked' }
        return json({ convo: c })
      }
      case 'chat.bsky.convo.leaveConvo': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        // 作成者はロックしてからでないと抜けられない (lexicon の OwnerCannotLeave)
        const c = chat.convos.find((x) => x.id === body.convoId)
        // 作成者はサーバ側で覚えている (画面に返すメンバー情報に役割がなくても拒否する)
        if (c?.kind?.lockStatus === 'unlocked' && c.ownerDid === ME) return json({ error: 'OwnerCannotLeave', message: 'owner must lock first' }, 400)
        return json({ rev: '9', convoId: body.convoId })
      }
      case 'chat.bsky.convo.acceptConvo': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body }); return json({ rev: '9', convoId: body.convoId })
      }
      case 'chat.bsky.convo.getConvoAvailability':
        return json({ canChat: true, convo: chat.convos[0] })
      // グループの管理 (#205)。作成者 (ownerDid) だけが管理でき、ロック中は名前の変更・追加を拒否する (lexicon のエラー)
      case 'chat.bsky.convo.getConvoMembers': {
        const c = chat.convos.find((x) => x.id === url.searchParams.get('convoId'))
        if (!c) return json({ error: 'InvalidConvo', message: 'not found' }, 400)
        if (chat.failNext.getConvoMembers > 0) { chat.failNext.getConvoMembers--; return json({ error: 'InternalServerError', message: 'mock failure' }, 500) }
        const limit = Number(url.searchParams.get('limit') || 50)
        const from = Number(url.searchParams.get('cursor') || 0)
        const all = c.members.map((m) => ({ ...m, kind: m.kind || { $type: 'chat.bsky.actor.defs#groupConvoMember', role: m.did === c.ownerDid ? 'owner' : 'standard' } }))
        const page = all.slice(from, from + limit)
        return json({ members: page, ...(from + limit < all.length ? { cursor: String(from + limit) } : {}) })
      }
      case 'chat.bsky.group.addMembers':
      case 'chat.bsky.group.removeMembers':
      case 'chat.bsky.group.editGroup':
      case 'chat.bsky.convo.unlockConvo': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        const short = nsid.split('.').pop()
        if (chat.delay[short]) await new Promise((r) => setTimeout(r, chat.delay[short]))
        if (chat.failNext[short] > 0) { chat.failNext[short]--; return json({ error: 'InternalServerError', message: 'mock failure' }, 500) }
        // 次の 1 回を、lexicon のエラー名で失敗させる (例: UserForbidsGroups)
        if (chat.failWith[short]) { const error = chat.failWith[short]; delete chat.failWith[short]; return json({ error, message: `mock ${error}` }, 400) }
        const c = chat.convos.find((x) => x.id === body.convoId)
        if (!c || c.kind.$type !== 'chat.bsky.convo.defs#groupConvo') return json({ error: 'InvalidConvo', message: 'not found' }, 400)
        if (c.ownerDid !== ME) return json({ error: 'InsufficientRole', message: 'owner only' }, 400)
        if (short === 'unlockConvo') {
          if (c.kind.lockStatusModerationOverride) return json({ error: 'ConvoLockedByModeration', message: 'locked by moderation' }, 400)
          c.kind = { ...c.kind, lockStatus: 'unlocked' }
          return json({ convo: c })
        }
        if (short !== 'removeMembers' && c.kind.lockStatus !== 'unlocked') return json({ error: 'ConvoLocked', message: 'locked' }, 400)
        if (short === 'editGroup') {
          const graphemes = [...new Intl.Segmenter().segment(body.name || '')].length
          if (!body.name || graphemes > 50 || Buffer.byteLength(body.name) > 500) return json({ error: 'InvalidRequest', message: 'Input/name must not be longer than 50 graphemes' }, 400)
          c.kind = { ...c.kind, name: body.name }
          return json({ convo: c })
        }
        if (short === 'removeMembers') {
          c.members = c.members.filter((m) => !body.members.includes(m.did))
          c.kind = { ...c.kind, memberCount: c.members.length }
          return json({ convo: c })
        }
        // addMembers
        if (chat.emptyAdd) return json({ convo: c, addedMembers: [] })
        const fresh = body.members.filter((did) => !c.members.some((m) => m.did === did))
        if (c.members.length + fresh.length > c.kind.memberLimit) return json({ error: 'MemberLimitReached', message: 'member limit' }, 400)
        const r = await relay(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles?${fresh.map((d) => 'actors=' + encodeURIComponent(d)).join('&')}`).catch(() => null)
        const profiles = r && r.ok ? (await r.json()).profiles : []
        const added = fresh.map((did) => {
          const p = profiles.find((x) => x.did === did) || {}
          return { did, handle: p.handle || 'handle.invalid', displayName: p.displayName, kind: { $type: 'chat.bsky.actor.defs#groupConvoMember', role: 'standard', addedBy: ME_P } }
        })
        c.members = [...c.members, ...added]
        c.kind = { ...c.kind, memberCount: c.members.length }
        return json({ convo: c, addedMembers: added })
      }
      case 'chat.bsky.group.createGroup': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body }); return json({ convo: chat.convos[1] })
      }
      case 'app.bsky.bookmark.createBookmark':
      case 'app.bsky.bookmark.deleteBookmark':
      case 'app.bsky.graph.muteThread':
      case 'app.bsky.graph.unmuteThread':
      case 'app.bsky.notification.putActivitySubscription': {
        const body = JSON.parse(req.postData() || '{}')
        calls.push({ nsid, body })
        if (nsid === 'app.bsky.bookmark.createBookmark') bookmarks.push(body.uri)
        return json(nsid === 'app.bsky.notification.putActivitySubscription' ? body : {})
      }
      case 'app.bsky.bookmark.getBookmarks': {
        if (!bookmarks.length) return json({ bookmarks: [] })
        const r = await relay('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?' + bookmarks.map((u) => 'uris=' + encodeURIComponent(u)).join('&'))
        const { posts } = await r.json()
        return json({ bookmarks: posts.map((p) => ({ subject: { uri: p.uri, cid: p.cid }, item: { ...p, $type: 'app.bsky.feed.defs#postView' } })) })
      }
      case 'app.bsky.draft.createDraft': {
        const body = JSON.parse(req.postData())
        const id = '3m2abcdefgh2' + 'abcdefghij'[drafts.length]
        drafts.push({ id, draft: body.draft, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
        calls.push({ nsid, body })
        return json({ id })
      }
      case 'app.bsky.draft.updateDraft': {
        const body = JSON.parse(req.postData())
        const d = drafts.find((x) => x.id === body.draft.id); if (d) d.draft = body.draft.draft
        calls.push({ nsid, body })
        return json({})
      }
      case 'app.bsky.draft.deleteDraft': {
        const body = JSON.parse(req.postData())
        const i = drafts.findIndex((x) => x.id === body.id); if (i >= 0) drafts.splice(i, 1)
        calls.push({ nsid, body })
        return json({})
      }
      case 'app.bsky.draft.getDrafts':
        return json({ drafts })
      case 'app.bsky.graph.getKnownFollowers':
        return json({ subject: {}, followers: [] })
      // 自分 (bsky.app) がメンバーに入った、他の人のスターターパック (#121)。それ以外は公開 AppView へ
      case 'app.bsky.graph.getStarterPack':
        if (url.searchParams.get('starterPack') === MOCK_PACK.uri) return json({ starterPack: mockPackView() })
        break
      case 'app.bsky.graph.getList':
        if (url.searchParams.get('list') === MOCK_LIST) {
          return json({ list: mockListView(), items: [ALICE_FULL, ME_P].map((subject, i) => ({ uri: `at://${ALICE.did}/app.bsky.graph.listitem/3kmockitem${i}22`, subject })) })
        }
        break
      case 'app.bsky.feed.getListFeed':
        if (url.searchParams.get('list') === MOCK_LIST) return json({ feed: [] })
        break
      case 'com.atproto.moderation.createReport': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        return json({ id: calls.length, reasonType: body.reasonType, subject: body.subject, reportedBy: ME, createdAt: new Date().toISOString() })
      }
      case 'com.atproto.repo.applyWrites': {
        const body = JSON.parse(req.postData()); calls.push({ nsid, body })
        // 書き込みごとの結果を返す。リンクのレコードは保持して getRecord で返す
        const results = (body.writes || []).map((w) => {
          const kind = (w.$type || '').split('#')[1]
          const rkey = w.rkey || nextTid()
          if (w.collection === 'app.bsky.actor.link') {
            if (kind === 'delete') delete linkRecords[rkey]
            else linkRecords[rkey] = w.value
          }
          if (kind === 'delete') return { $type: 'com.atproto.repo.applyWrites#deleteResult' }
          return { $type: `com.atproto.repo.applyWrites#${kind}Result`, uri: `at://${ME}/${w.collection}/${rkey}`, cid: CID, validationStatus: 'valid' }
        })
        return json({ results })
      }
      case 'app.bsky.ageassurance.getConfig':
        return json(ageAssurance.config)
      case 'app.bsky.ageassurance.getState':
        calls.push({ nsid, params: Object.fromEntries(url.searchParams) })
        return json({ state: ageAssurance.state, metadata: { accountCreatedAt: '2023-04-12T04:53:57.057Z' } })
      case 'app.bsky.ageassurance.begin': {
        const body = JSON.parse(req.postData() || '{}'); calls.push({ nsid, body })
        if (!/^[^@\s]+@[^@\s]+$/.test(body.email || '')) return json({ error: 'InvalidEmail', message: 'invalid email' }, 400)
        const region = ageAssurance.config.regions.find((r) => r.countryCode === body.countryCode && (!r.regionCode || r.regionCode === body.regionCode))
        if (!region) return json({ error: 'RegionNotSupported', message: 'region not supported' }, 400)
        ageAssurance.state = { status: 'pending', access: 'safe', lastInitiatedAt: now() }
        return json(ageAssurance.state)
      }
      default:
        if (/^com.atproto.(space|personalspace|memberspace|managedspace)./.test(nsid)) {
          if (spaceOptions.unsupported) return json({ error: 'MethodNotImplemented', message: 'Method Not Implemented' }, 501)
          if (spaceOptions.scopeMissing) return json({ error: 'ScopeMissingError', message: 'Missing required scope' }, 403)
          return handleSpace(nsid, req, url, caller, json)
        }
        break
      case 'com.atproto.repo.getRecord':
        if (url.searchParams.get('collection') === 'app.bsky.actor.link') {
          const rkey = url.searchParams.get('rkey')
          const r = linkRecords[rkey]
          return r ? json({ uri: `at://${ME}/app.bsky.actor.link/${rkey}`, cid: CID, value: r }) : json({ error: 'RecordNotFound', message: 'not found' }, 400)
        }
        if (url.searchParams.get('collection') === 'app.bsky.actor.profile' && records['app.bsky.actor.profile']) {
          return json({ uri: `at://${ME}/app.bsky.actor.profile/self`, cid: CID, value: records['app.bsky.actor.profile'] })
        }
        if (url.searchParams.get('collection') === 'org.forza7.redocean.settings') {
          const r = records['org.forza7.redocean.settings']
          return r ? json({ uri: `at://${ME}/org.forza7.redocean.settings/self`, cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm', value: r }) : json({ error: 'RecordNotFound', message: 'not found' }, 400)
        }
        if (url.searchParams.get('collection') !== 'chat.bsky.actor.declaration') {
          const r = await relay('https://bsky.social/xrpc/com.atproto.repo.getRecord' + url.search)
          return json(await r.json(), r.status)
        }
        return json({ error: 'RecordNotFound', message: 'not found' }, 400)
      case 'com.atproto.repo.putRecord': {
        const body = JSON.parse(req.postData())
        calls.push({ nsid, body })
        records[body.collection] = body.record
        return json({ uri: `at://${ME}/${body.collection}/${body.rkey}`, cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm' })
      }
      case 'com.atproto.repo.createRecord': {
        const body = JSON.parse(req.postData())
        posted.push(body)
        if (body.collection === 'app.bsky.graph.block') {
          const rkey = nextTid()
          blockRecords[rkey] = body.record.subject
          return json({ uri: `at://${ME}/${body.collection}/${rkey}`, cid: CID })
        }
        if (body.collection === 'app.bsky.graph.referencelistoptout') {
          const uri = `at://${ME}/${body.collection}/${nextTid()}`
          optOuts[body.record.subject] = uri
          return json({ uri, cid: CID })
        }
        // E2E で失敗させたい投稿 (#127 の続きから投稿する確認)
        if (body.collection === 'app.bsky.feed.post' && failNextPost.count > 0) {
          failNextPost.count--
          return json({ error: 'InternalServerError', message: 'mock failure' }, 500)
        }
        // 投稿ごとに別の URI を返す (スレッドの返信先を確かめられるように)
        const rkey = ['app.bsky.feed.post', 'app.bsky.feed.like', 'app.bsky.feed.repost'].includes(body.collection) ? nextTid() : '3kxxxxxxxxx2a'
        return json({ uri: `at://${body.repo || ME}/${body.collection}/${rkey}`, cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm' })
      }
      case 'com.atproto.repo.deleteRecord': {
        const body = JSON.parse(req.postData() || '{}'); calls.push({ nsid, body })
        if (body.collection === 'app.bsky.graph.block') delete blockRecords[body.rkey]
        if (body.collection === 'app.bsky.graph.referencelistoptout') {
          for (const [list, uri] of Object.entries(optOuts)) if (uri.endsWith('/' + body.rkey)) delete optOuts[list]
        }
        return json({})
      }
      case 'com.atproto.repo.deleteRecord':
        return json({})
      case 'com.atproto.server.getServiceAuth':
        calls.push({ nsid, params: Object.fromEntries(url.searchParams) })
        return json({ token: `service-${url.searchParams.get('lxm')}` })
      case 'com.atproto.repo.uploadBlob':
        return json({ blob: { $type: 'blob', ref: { $link: 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku' }, mimeType: 'image/jpeg', size: 1000 } })
      case 'com.atproto.identity.resolveHandle': {
        const r = await relay('https://public.api.bsky.app' + url.pathname + url.search)
        return json(await r.json(), r.status)
      }
    }
    // 読み取り系は公開 AppView へ
    let target = 'https://public.api.bsky.app' + url.pathname + url.search
    if (nsid === 'app.bsky.feed.getTimeline') {
      const u = new URL('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed')
      u.searchParams.set('actor', 'bsky.app'); u.searchParams.set('limit', '20')
      if (url.searchParams.get('cursor')) u.searchParams.set('cursor', url.searchParams.get('cursor'))
      target = u.href
    }
    // 投稿検索は公開 AppView が認証なしでは返さないため、bsky.app の投稿を検索結果として返す
    if (nsid === 'app.bsky.feed.searchPosts') {
      const u = new URL('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed')
      u.searchParams.set('actor', 'bsky.app'); u.searchParams.set('limit', '10'); u.searchParams.set('filter', 'posts_no_replies')
      if (url.searchParams.get('cursor')) u.searchParams.set('cursor', url.searchParams.get('cursor'))
      try {
        const data = await (await relay(u.href)).json()
        return json({ posts: (data.feed ?? []).map((i) => i.post), cursor: data.cursor })
      } catch (e) {
        return json({ error: 'Proxy', message: String(e) }, 502)
      }
    }
    if (nsid === 'app.bsky.notification.listNotifications') {
      if (multi.notificationFail.has(caller)) return json({ error: 'InternalServerError', message: 'mock failure' }, 500)
      const list = caller === ME ? notifications : multi.notifications[caller] || []
      // reasons で種類を絞る (#126)
      const reasons = url.searchParams.getAll('reasons')
      const filtered = reasons.length ? list.filter((n) => reasons.includes(n.reason)) : list
      // limit と cursor (先頭からの件数) でページを分ける (#114 のページの境目の確認)
      const limit = Number(url.searchParams.get('limit')) || 50
      const start = Number(url.searchParams.get('cursor')) || 0
      const end = start + limit
      return json({ notifications: filtered.slice(start, end), ...(end < filtered.length ? { cursor: String(end) } : {}) })
    }
    if (nsid === 'app.bsky.graph.getMutes') return json({ mutes: [] })
    if (nsid === 'app.bsky.graph.getBlocks') return json({ blocks: [] })
    if (nsid === 'app.bsky.feed.getActorLikes') return json({ feed: [] })
    try {
      const r = await relay(target, { headers: { 'atproto-accept-labelers': req.headers()['atproto-accept-labelers'] ?? '' } })
      let text = await r.text()
      // アカウントごとの viewer (返信・引用の制限、いいね・リポスト済み) を付ける (#106・#177)
      if (nsid === 'app.bsky.feed.getPosts' && r.ok && (multi.postViewers[caller] || multi.postPatches[caller])) {
        const data = JSON.parse(text)
        const viewers = multi.postViewers[caller] || {}
        const patches = multi.postPatches[caller] || {}
        data.posts = (data.posts || []).map((p) => (patches[p.uri] ? { ...p, ...patches[p.uri] } : p))
        // '*' はすべての投稿に当てる (null は見えない投稿として返さない)
        const of = (uri) => (uri in viewers ? viewers[uri] : viewers['*'])
        data.posts = (data.posts || []).filter((p) => of(p.uri) !== null).map((p) => (of(p.uri) ? { ...p, viewer: { ...(p.viewer || {}), ...of(p.uri) } } : p))
        text = JSON.stringify(data)
      }
      // ブロック中の相手は viewer.blocking を付ける (公開 AppView は認証なしのため viewer を返さない)
      if (nsid === 'app.bsky.actor.getProfile' && r.ok) {
        const p = JSON.parse(text)
        const rkey = Object.keys(blockRecords).find((k) => blockRecords[k] === p.did)
        if (rkey) text = JSON.stringify({ ...p, viewer: { ...(p.viewer ?? {}), blocking: `at://${ME}/app.bsky.graph.block/${rkey}` } })
      }
      return route.fulfill({ status: r.status, contentType: 'application/json', body: text, headers: { 'access-control-allow-origin': '*' } })
    } catch (e) {
      return json({ error: 'Proxy', message: String(e) }, 502)
    }
  })
}
/** スペースの API (簡略版) */
function handleSpace(nsid, req, url, caller, json) {
  const body = req.method() === 'POST' ? JSON.parse(req.postData() || '{}') : {}
  const p = (k) => body[k] ?? url.searchParams.get(k)
  const ref = p('space')
  const sp = ref ? spaces[ref] : null
  const notFound = (error = 'SpaceNotFound') => json({ error, message: 'not found' }, 400)
  const canRead = (s) => s.authority === caller || s.members[caller]?.read
  const canWrite = (s) => s.authority === caller || s.members[caller]?.write
  // 他の人のスペースを読む流れ (#220・#221): delegation token → credential → 署名つきの読み取り。
  // 署名は確かめない。credential には読む人の DID とスペースを入れ、読むたびにメンバーかどうかを確かめ直す
  const readerOk = (s, did) => s && (s.authority === did || s.members[did]?.read)
  const auth = req.headers()['authorization'] || ''
  if (auth.startsWith('Atproto-Space-Credential ')) {
    let cred = null
    try {
      cred = JSON.parse(Buffer.from(auth.slice('Atproto-Space-Credential '.length), 'base64url').toString())
    } catch {
      // 読めない credential は断る
    }
    spaceOptions.signedReads.push({ nsid, viewer: cred?.viewer, space: ref, repo: p('repo') })
    if (!cred || cred.space !== ref || !readerOk(sp, cred.viewer)) return json({ error: 'AuthRequired', message: 'invalid credential' }, 401)
    if (nsid === 'com.atproto.space.listWriters') {
      return json({ repos: Object.keys(sp.repos).map((repo) => ({ $type: 'com.atproto.space.defs#repoView', repo })) })
    }
    if (nsid === 'com.atproto.space.listRecords') {
      const repo = sp.repos[p('repo')] || {}
      const out = Object.entries(repo[p('collection')] || {}).map(([rkey, value]) => ({ rkey, cid: CID, value }))
      return json({ records: out })
    }
    return json({ error: 'MethodNotImplemented', message: `mock: ${nsid}` }, 501)
  }
  switch (nsid) {
    case 'com.atproto.space.getDelegationToken':
      return json({ token: Buffer.from(JSON.stringify({ viewer: caller, space: ref })).toString('base64url') })
    case 'com.atproto.space.authorizeSpaceSync': {
      let deleg = null
      try {
        deleg = JSON.parse(Buffer.from(body.delegationToken || '', 'base64url').toString())
      } catch {
        // 読めないトークンは断る
      }
      // メンバーでない・スペースがない (消された) ときは SpaceNotFound (手元の PDS と同じ)
      if (!deleg || deleg.space !== ref || !readerOk(sp, deleg.viewer)) return notFound()
      return json({ credential: Buffer.from(JSON.stringify({ viewer: deleg.viewer, space: ref })).toString('base64url') })
    }
    case 'com.atproto.space.createSpace': {
      const skey = body.skey || nextTid()
      const r = `at:space/${caller}/${body.spaceType}/${skey}`
      if (spaces[r]) return json({ error: 'SpaceAlreadyExists', message: 'exists' }, 400)
      spaces[r] = { authority: caller, type: body.spaceType, skey, policy: body.policy, members: {}, repos: {} }
      return json({ space: r })
    }
    case 'com.atproto.space.getSpace':
      if (!sp || sp.authority !== caller) return notFound()
      return json({ space: ref, policy: sp.policy })
    case 'com.atproto.space.updateSpace':
      if (!sp || sp.authority !== caller) return notFound()
      sp.policy = body.policy
      return json({})
    case 'com.atproto.space.deleteSpace':
      if (!sp || sp.authority !== caller) return notFound()
      delete spaces[ref]
      return json({})
    case 'com.atproto.space.listSpaces': {
      const type = p('spaceType')
      const list = Object.entries(spaces)
        .filter(([, s]) => (s.authority === caller || s.repos[caller]) && (!type || s.type === type))
        .map(([r]) => ({ space: r }))
      return json({ spaces: list })
    }
    case 'com.atproto.space.putRecord':
    case 'com.atproto.space.createRecord': {
      if (!sp) return notFound()
      if (body.repo !== caller || !canWrite(sp)) return json({ error: 'AuthRequired', message: 'not allowed' }, 401)
      const rkey = body.rkey || nextTid()
      const repo = (sp.repos[caller] ??= {})
      const col = (repo[body.collection] ??= {})
      if (nsid.endsWith('createRecord') && col[rkey]) return json({ error: 'RecordAlreadyExists', message: 'exists' }, 400)
      col[rkey] = body.record
      calls.push({ nsid, body })
      return json({ uri: `${ref}/${caller}/${body.collection}/${rkey}`, cid: CID })
    }
    case 'com.atproto.space.deleteRecord': {
      if (!sp) return notFound()
      if (body.repo !== caller) return json({ error: 'AuthRequired', message: 'not allowed' }, 401)
      delete sp.repos[caller]?.[body.collection]?.[body.rkey]
      calls.push({ nsid, body })
      return json({})
    }
    case 'com.atproto.space.getRecord': {
      if (!sp || !canRead(sp)) return notFound()
      const v = sp.repos[p('repo')]?.[p('collection')]?.[p('rkey')]
      if (!v) return notFound('RecordNotFound')
      return json({ uri: `${ref}/${p('repo')}/${p('collection')}/${p('rkey')}`, cid: CID, value: v })
    }
    case 'com.atproto.space.listRecords': {
      if (!sp || !canRead(sp)) return notFound()
      const repo = sp.repos[p('repo')] || {}
      const cols = p('collection') ? [p('collection')] : Object.keys(repo)
      const out = cols.flatMap((c) => Object.entries(repo[c] || {}).map(([rkey, value]) => ({ collection: c, rkey, cid: CID, value })))
      return json({ records: out })
    }
    case 'com.atproto.memberspace.putMembers':
      if (!sp || sp.authority !== caller) return notFound()
      for (const m of body.members || []) sp.members[m.did] = { read: m.read, write: m.write }
      return json({})
    case 'com.atproto.memberspace.removeMembers':
      if (!sp || sp.authority !== caller) return notFound()
      for (const d of body.dids || body.members || []) delete sp.members[typeof d === 'string' ? d : d.did]
      return json({})
    case 'com.atproto.memberspace.listMembers':
      if (!sp || sp.authority !== caller) return notFound()
      return json({ members: Object.entries(sp.members).map(([did, m]) => ({ did, ...m })) })
  }
  return json({ error: 'MethodNotImplemented', message: `mock: ${nsid}` }, 501)
}
module.exports = { install, spaces, spaceOptions, chat, failNextPost, posted, calls, ME, SECOND, multi, proxies, records, linkRecords, ageAssurance, blockRecords, notifications, optOuts, MOCK_PACK, MOCK_LIST }
