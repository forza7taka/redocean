import { describe, expect, it } from 'vitest'
import { filterByReason, NOTIFICATION_FILTER_KEYS, NOTIFICATION_FILTERS, visibleNotifications } from '@/lib/notificationItems'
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
