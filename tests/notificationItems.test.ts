import { describe, expect, it } from 'vitest'
import { visibleNotifications } from '@/lib/notificationItems'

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
