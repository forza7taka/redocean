import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { advanceMarker, dividerIndex, markerOf, overlaps, passedRange, sortAtOf, unreadCount } from '@/lib/readMarker'
import { feedItemKey } from '@/lib/useFeed'
import { MAX_READ_MARKERS, readMarkerId, useReadMarkersStore } from '@/stores/readMarkers'

const post = (uri: string, minute: number) => ({ post: { uri, indexedAt: `2026-11-28T10:${String(minute).padStart(2, '0')}:00.000Z` } })
const repost = (uri: string, minute: number, by: string) => ({
  ...post(uri, 0),
  reason: {
    $type: 'app.bsky.feed.defs#reasonRepost',
    by: { did: by },
    indexedAt: `2026-11-28T10:${String(minute).padStart(2, '0')}:00.000Z`,
  },
})

// 新しい順: e(50) d(40) c(30) b(20) a(10)
const items = [post('e', 50), post('d', 40), post('c', 30), post('b', 20), post('a', 10)]
const keys = (...uris: string[]) => new Set(uris.map((u) => feedItemKey(items.find((i) => i.post.uri === u)!)))

describe('readMarker', () => {
  it('リポストはリポストした日時で並ぶ', () => {
    expect(sortAtOf(repost('x', 45, 'did:plc:a'))).toBe('2026-11-28T10:45:00.000Z')
    expect(sortAtOf(post('x', 5))).toBe('2026-11-28T10:05:00.000Z')
  })

  it('区切りは最初の既読アイテムの前に入り、未読件数が分かる', () => {
    const marker = markerOf(items[2]) // c まで読んだ
    expect(dividerIndex(items, marker)).toBe(2)
    expect(unreadCount(items, marker)).toEqual({ count: 2, more: false })
    expect(dividerIndex(items, null)).toBe(-1)
    // 読み込んだ範囲より古い既読位置: 先にまだ未読がある
    const old = { key: 'zzz', sortAt: '2026-11-28T09:00:00.000Z' }
    expect(dividerIndex(items, old)).toBe(-1)
    expect(unreadCount(items, old)).toEqual({ count: 5, more: true })
  })

  it('既読位置のすぐ上から途切れずに見た範囲だけ既読にする', () => {
    const marker = markerOf(items[2])
    // d だけ見た → d まで進む
    expect(advanceMarker(items, marker, (i) => keys('d').has(feedItemKey(i)))?.key).toBe(feedItemKey(items[1]))
    // e だけ見た (d を飛ばした) → 進まない
    expect(advanceMarker(items, marker, (i) => keys('e').has(feedItemKey(i)))).toBeNull()
    // 上から下まで見た → e まで
    expect(advanceMarker(items, marker, () => true)?.key).toBe(feedItemKey(items[0]))
  })

  it('既読位置がなければ、見た中で最も新しいものにする', () => {
    expect(advanceMarker(items, null, (i) => keys('c', 'b').has(feedItemKey(i)))?.key).toBe(feedItemKey(items[2]))
    expect(advanceMarker(items, null, () => false)).toBeNull()
  })

  it('既読位置は戻らない', () => {
    const marker = markerOf(items[0])
    expect(advanceMarker(items, marker, () => true)).toBeNull()
  })

  it('速くスクロールして通り過ぎた範囲も見たことにする (ボタンで移動したときは除く)', () => {
    const prev = { top: 0, bottom: 800 }
    const cur = { top: 3000, bottom: 3800 }
    expect(passedRange(prev, cur, false)).toEqual({ top: 0, bottom: 3800 })
    expect(passedRange(prev, cur, true)).toEqual(cur)
    expect(passedRange(null, cur, false)).toEqual(cur)
    expect(overlaps({ top: 1000, bottom: 1200 }, { top: 0, bottom: 3800 })).toBe(true)
    expect(overlaps({ top: 1000, bottom: 1200 }, cur)).toBe(false)
  })
})

describe('readMarkers ストア', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('アカウント・フィードごとに覚え、古いものから消す', () => {
    const store = useReadMarkersStore()
    const id = readMarkerId('did:plc:me', { type: 'timeline', value: 'following' })
    expect(id).toBe('did:plc:me|timeline:following')
    store.set(id, markerOf(items[0]))
    expect(store.get(id)).toEqual(markerOf(items[0]))
    expect(store.get('did:plc:other|timeline:following')).toBeNull()
    for (let i = 0; i < MAX_READ_MARKERS + 5; i++) store.set(`x${i}`, markerOf(items[1]))
    expect(Object.keys(store.markers)).toHaveLength(MAX_READ_MARKERS)
  })
})
