import { describe, expect, it } from 'vitest'
import {
  filterByReason,
  fromFollowing,
  groupNames,
  groupNotifications,
  NOTIFICATION_FILTER_KEYS,
  NOTIFICATION_FILTERS,
  visibleNotifications,
} from '@/lib/notificationItems'
import type { NotificationFilter } from '@/lib/notificationItems'

const n = (uri: string, did: string, viewer?: { muted?: boolean; blocking?: string }) => ({
  uri,
  reason: 'like',
  author: { did, viewer },
})

describe('通知の表示 (#109)', () => {
  const list = [n('1', 'did:plc:a'), n('2', 'did:plc:b', { muted: true }), n('3', 'did:plc:c', { blocking: 'at://x' }), n('4', 'did:plc:a')]

  it('ミュート・ブロック中の相手からの通知は隠す', () => {
    expect(visibleNotifications(list).map((x) => x.uri)).toEqual(['1', '4'])
  })

  it('その場でミュート・ブロックした相手の通知は、同じ相手の他の通知もまとめて隠す', () => {
    expect(visibleNotifications(list, new Set(['did:plc:a']))).toEqual([])
    expect(visibleNotifications(list, new Set(['did:plc:z'])).map((x) => x.uri)).toEqual(['1', '4'])
  })
})

describe('通知の種類のタブ (#126)', () => {
  const list = ['like', 'reply', 'quote', 'mention', 'follow', 'subscribed-post', 'repost'].map((reason, i) => ({ uri: String(i), reason }))
  const reasonsOf = (f: NotificationFilter) => filterByReason(list, f).map((x) => x.reason)

  it('すべては絞り込まない', () => {
    expect(NOTIFICATION_FILTERS.all).toBeNull()
    expect(reasonsOf('all')).toHaveLength(list.length)
  })

  it('種類ごとに、その種類だけを残す', () => {
    expect(reasonsOf('replies')).toEqual(['reply', 'quote'])
    expect(reasonsOf('mentions')).toEqual(['mention'])
    expect(reasonsOf('follows')).toEqual(['follow'])
    expect(reasonsOf('subscribed')).toEqual(['subscribed-post'])
  })

  it('タブの並びは「すべて」が先頭', () => {
    expect(NOTIFICATION_FILTER_KEYS[0]).toBe('all')
  })
})

describe('通知のまとめ表示 (#114)', () => {
  const POST = 'at://did:plc:me/app.bsky.feed.post/1'
  const OTHER = 'at://did:plc:me/app.bsky.feed.post/2'
  const REPOST = 'at://did:plc:me/app.bsky.feed.repost/1'
  const t0 = Date.parse('2026-12-01T12:00:00Z')
  const hoursAgo = (h: number) => new Date(t0 - h * 3600_000).toISOString()
  let seq = 0
  const g = (reason: string, did: string, reasonSubject?: string, h = 0) => ({
    uri: `at://${did}/x/${seq++}`,
    reason,
    reasonSubject,
    indexedAt: hoursAgo(h),
    author: { did },
  })

  it('同じ投稿へのいいねを 1 件にまとめ、人を新しい順に並べる', () => {
    const list = [g('like', 'a', POST, 0), g('like', 'b', POST, 1), g('like', 'c', POST, 2)]
    const groups = groupNotifications(list)
    expect(groups).toHaveLength(1)
    expect(groups[0]!.authors.map((a) => a.did)).toEqual(['a', 'b', 'c'])
    expect(groups[0]!.latest).toBe(list[0])
    expect(groups[0]!.key).toBe(list[0]!.uri)
  })

  it('種類 (いいね・リポスト・via-repost) と対象が違えば別のまとまり', () => {
    const list = [
      g('like', 'a', POST),
      g('repost', 'b', POST),
      g('like', 'c', OTHER),
      g('like-via-repost', 'd', REPOST),
      g('repost-via-repost', 'e', REPOST),
      g('like', 'f', POST),
      g('like-via-repost', 'g', REPOST),
      g('repost', 'h', POST),
    ]
    const groups = groupNotifications(list)
    expect(groups.map((x) => [x.reason, x.authors.map((a) => a.did).join()])).toEqual([
      ['like', 'a,f'],
      ['repost', 'b,h'],
      ['like', 'c'],
      ['like-via-repost', 'd,g'],
      ['repost-via-repost', 'e'],
    ])
  })

  it('フォロー・返信など、いいね・リポスト以外はまとめない', () => {
    const list = [g('follow', 'a'), g('follow', 'b'), g('reply', 'c', POST), g('reply', 'd', POST), g('quote', 'e', POST)]
    expect(groupNotifications(list)).toHaveLength(5)
  })

  it('対象 (reasonSubject) のないいいねはまとめない', () => {
    expect(groupNotifications([g('like', 'a'), g('like', 'b')])).toHaveLength(2)
  })

  it('同じ人が何度もいいねしても、人は 1 回だけ数える (通知は残す)', () => {
    const groups = groupNotifications([g('like', 'a', POST), g('like', 'a', POST), g('like', 'b', POST)])
    expect(groups[0]!.authors.map((a) => a.did)).toEqual(['a', 'b'])
    expect(groups[0]!.items).toHaveLength(3)
  })

  it('同じ投稿へのいいね 50 件も 1 件にまとまる', () => {
    const list = Array.from({ length: 50 }, (_, i) => g('like', `u${i}`, POST, i * 0.1))
    const groups = groupNotifications(list)
    expect(groups).toHaveLength(1)
    expect(groups[0]!.authors).toHaveLength(50)
    expect(groupNames(groups[0]!.authors).others).toBe(48)
  })

  it('48 時間より前のものは別のまとまりにする (まとまりの一番新しい通知から数える)', () => {
    const list = [g('like', 'a', POST, 0), g('like', 'b', POST, 40), g('like', 'c', POST, 80), g('like', 'd', POST, 200)]
    const groups = groupNotifications(list)
    expect(groups.map((x) => x.authors.map((a) => a.did).join())).toEqual(['a,b', 'c', 'd'])
  })

  it('48 時間より短い間隔でいいねが続いても、数珠つなぎで何日分もまとめない', () => {
    // 24 時間ごとに 7 日分
    const list = Array.from({ length: 8 }, (_, i) => g('like', `d${i}`, POST, i * 24))
    const groups = groupNotifications(list)
    expect(groups.map((x) => x.authors.map((a) => a.did).join())).toEqual(['d0,d1,d2', 'd3,d4,d5', 'd6,d7'])
    for (const x of groups) {
      const span = Date.parse(x.items[0]!.indexedAt) - Date.parse(x.items[x.items.length - 1]!.indexedAt)
      expect(span).toBeLessThanOrEqual(48 * 3600_000)
    }
  })

  it('間にほかの通知があってもまとめ、まとまりは一番新しい通知の位置に置く', () => {
    const list = [g('like', 'a', POST), g('follow', 'x'), g('like', 'b', POST)]
    const groups = groupNotifications(list)
    expect(groups.map((x) => x.reason)).toEqual(['like', 'follow'])
    expect(groups[0]!.authors).toHaveLength(2)
  })

  it('ページの続きを足しても、まとまりの key は変わらない (割れない)', () => {
    const page1 = [g('like', 'a', POST), g('like', 'b', POST)]
    const page2 = [g('like', 'c', POST), g('repost', 'd', POST)]
    const before = groupNotifications(page1)
    const after = groupNotifications([...page1, ...page2])
    expect(after[0]!.key).toBe(before[0]!.key)
    expect(after[0]!.authors).toHaveLength(3)
    expect(after).toHaveLength(2)
  })

  it('時刻が読めないものは幅を問わずにまとめる', () => {
    const bad = { ...g('like', 'b', POST), indexedAt: 'invalid' }
    expect(groupNotifications([g('like', 'a', POST), bad, g('like', 'c', POST, 10)])).toHaveLength(1)
  })

  it('まとめる設定がオフなら、すべて 1 件ずつ', () => {
    const list = [g('like', 'a', POST), g('like', 'b', POST)]
    const groups = groupNotifications(list, { enabled: false })
    expect(groups).toHaveLength(2)
    expect(groups.map((x) => x.authors.length)).toEqual([1, 1])
  })

  it('ミュート中の人は、まとめる前に除く', () => {
    const list = [
      { ...g('like', 'a', POST), author: { did: 'a', viewer: { muted: true } } },
      { ...g('like', 'b', POST), author: { did: 'b' } },
    ]
    const groups = groupNotifications(visibleNotifications(list))
    expect(groups).toHaveLength(1)
    expect(groups[0]!.authors.map((a) => a.did)).toEqual(['b'])
  })

  it('名前は 2 人まで出し、残りは人数にする', () => {
    expect(groupNames(['a'])).toEqual({ shown: ['a'], others: 0 })
    expect(groupNames(['a', 'b'])).toEqual({ shown: ['a', 'b'], others: 0 })
    expect(groupNames(['a', 'b', 'c'])).toEqual({ shown: ['a', 'b'], others: 1 })
  })
})

describe('フォロー中の人だけ (#114)', () => {
  it('自分がフォローしている人からの通知だけを残す', () => {
    const list = [
      { uri: '1', author: { viewer: { following: 'at://did:plc:me/app.bsky.graph.follow/1' } } },
      { uri: '2', author: { viewer: {} } },
      { uri: '3', author: {} },
      { uri: '4', author: { viewer: { following: '' } } },
    ]
    expect(fromFollowing(list).map((x) => x.uri)).toEqual(['1'])
  })
})
