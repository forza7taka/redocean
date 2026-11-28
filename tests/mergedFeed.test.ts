import { describe, expect, it } from 'vitest'
import { createMergedFeed, safeThreshold, sortTime } from '@/lib/mergedFeed'
import type { SourceFetch } from '@/lib/mergedFeed'
import type { FeedViewPost } from '@/types'

const BASE = Date.parse('2026-01-01T00:00:00Z')
/** minutes 分前の投稿 */
function post(id: string, minutes: number, repostMinutes?: number): FeedViewPost {
  const item = {
    post: { uri: `at://did:plc:a/app.bsky.feed.post/${id}`, cid: 'c', indexedAt: new Date(BASE - minutes * 60_000).toISOString() },
  } as unknown as FeedViewPost
  if (repostMinutes !== undefined) {
    ;(item as { reason?: unknown }).reason = {
      $type: 'app.bsky.feed.defs#reasonRepost',
      by: { did: 'did:plc:b' },
      indexedAt: new Date(BASE - repostMinutes * 60_000).toISOString(),
    }
  }
  return item
}

/** pageSize 件ずつ返すフィード */
function source(items: FeedViewPost[], pageSize: number, calls: string[] = [], name = 's'): SourceFetch {
  return async (cursor) => {
    calls.push(`${name}:${cursor ?? ''}`)
    const start = cursor ? Number(cursor) : 0
    const page = items.slice(start, start + pageSize)
    const next = start + pageSize
    return { items: page, cursor: next < items.length ? String(next) : undefined }
  }
}

const ids = (items: FeedViewPost[]) => items.map((i) => i.post.uri.split('/').pop())

async function readAll(fetchPage: ReturnType<typeof createMergedFeed>) {
  const all: FeedViewPost[] = []
  let cursor: string | undefined
  for (let i = 0; i < 50; i++) {
    const res = await fetchPage(cursor)
    all.push(...res.items)
    cursor = res.cursor
    if (!cursor) break
  }
  return all
}

describe('mergedFeed', () => {
  it('リポストはリポストした時刻で並べる', () => {
    expect(sortTime(post('a', 10, 1))).toBe(BASE - 60_000)
    expect(sortTime(post('a', 10))).toBe(BASE - 600_000)
  })

  it('まだ読んでいないフィードがあれば何も出せない', () => {
    expect(
      safeThreshold([
        { buffer: [post('a', 1)], done: false },
        { buffer: [], done: false },
      ]),
    ).toBe(Infinity)
    expect(
      safeThreshold([
        { buffer: [post('a', 1)], done: false },
        { buffer: [], done: true },
      ]),
    ).toBe(BASE - 60_000)
  })

  it('複数のフィードを新しい順にまとめ、同じ投稿は 1 件にする', async () => {
    const a = [post('a1', 1), post('a2', 5), post('x', 9), post('a3', 20), post('a4', 30)]
    const b = [post('b1', 2), post('x', 9), post('b2', 10), post('b3', 25)]
    const all = await readAll(createMergedFeed([source(a, 2), source(b, 2)], { pageSize: 3 }))
    expect(ids(all)).toEqual(['a1', 'b1', 'a2', 'x', 'b2', 'a3', 'b3', 'a4'])
  })

  it('ページをまたいでも時刻の順が崩れない', async () => {
    // a は投稿が多く、b はまばら
    const a = Array.from({ length: 30 }, (_, i) => post(`a${i}`, i))
    const b = [post('b0', 3.5), post('b1', 40), post('b2', 41)]
    const fetchPage = createMergedFeed([source(a, 5), source(b, 1)], { pageSize: 5 })
    const all = await readAll(fetchPage)
    const times = all.map(sortTime)
    expect([...times].sort((x, y) => y - x)).toEqual(times)
    expect(all).toHaveLength(33)
  })

  it('それぞれのフィードを自分のカーソルで読み進める', async () => {
    const calls: string[] = []
    const a = Array.from({ length: 6 }, (_, i) => post(`a${i}`, i * 10))
    const b = Array.from({ length: 6 }, (_, i) => post(`b${i}`, i * 10 + 5))
    await readAll(createMergedFeed([source(a, 2, calls, 'a'), source(b, 2, calls, 'b')], { pageSize: 2 }))
    expect(calls.filter((c) => c.startsWith('a:'))).toEqual(['a:', 'a:2', 'a:4'])
    expect(calls.filter((c) => c.startsWith('b:'))).toEqual(['b:', 'b:2', 'b:4'])
  })

  it('失敗したフィードを飛ばして、ほかのフィードを表示する', async () => {
    const broken: SourceFetch = async () => {
      throw new Error('down')
    }
    const all = await readAll(createMergedFeed([broken, source([post('a', 1), post('b', 2)], 5)]))
    expect(ids(all)).toEqual(['a', 'b'])
  })

  it('すべてのフィードが失敗したらエラーにする', async () => {
    const broken: SourceFetch = async () => {
      throw new Error('down')
    }
    await expect(createMergedFeed([broken, broken])(undefined)).rejects.toThrow('down')
  })

  it('cursor なしの呼び出し (新着の確認) は読み進めている状態を変えない', async () => {
    const a = Array.from({ length: 10 }, (_, i) => post(`a${i}`, i))
    const fetchPage = createMergedFeed([source(a, 3)], { pageSize: 3 })
    const first = await fetchPage(undefined)
    expect(ids(first.items)).toEqual(['a0', 'a1', 'a2'])
    const head = await fetchPage(undefined)
    expect(ids(head.items)).toEqual(['a0', 'a1', 'a2'])
    const second = await fetchPage(first.cursor)
    expect(ids(second.items)).toEqual(['a3', 'a4', 'a5'])
  })
})
