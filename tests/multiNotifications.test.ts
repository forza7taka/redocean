import { describe, expect, it, vi } from 'vitest'
import { latestIndexedAt, NotificationMerger, totalUnread } from '@/lib/multiNotifications'
import type { MergeSource, SourcePage } from '@/lib/multiNotifications'

interface N {
  id: string
  at: string
}
const at = (min: number) => new Date(Date.UTC(2026, 0, 1, 12, min)).toISOString()
const n = (id: string, min: number): N => ({ id, at: at(min) })

/** ページの配列から取得関数を作る (cursor はページ番号) */
function pages(id: string, list: N[][]): MergeSource<N> & { calls: (string | undefined)[] } {
  const calls: (string | undefined)[] = []
  return {
    id,
    calls,
    fetch: async (cursor?: string): Promise<SourcePage<N>> => {
      calls.push(cursor)
      const i = cursor ? Number(cursor) : 0
      return { items: list[i] ?? [], cursor: i + 1 < list.length ? String(i + 1) : undefined }
    },
  }
}

async function drain(m: NotificationMerger<N>) {
  const out: N[] = []
  for (let i = 0; i < 20 && !m.done; i++) out.push(...(await m.loadMore()))
  return out
}

describe('複数アカウントの通知をまとめる', () => {
  it('新しい順に 1 本にまとめ、順番が前後しない', async () => {
    const a = pages('a', [
      [n('a1', 50), n('a2', 40)],
      [n('a3', 20), n('a4', 10)],
    ])
    const b = pages('b', [[n('b1', 45), n('b2', 30), n('b3', 15), n('b4', 5)]])
    const m = new NotificationMerger([a, b], (x) => x.at)
    const first = await m.loadMore()
    // a は 40 分より前をまだ読んでいないので、b の 30 分以前は出さない
    expect(first.map((x) => x.id)).toEqual(['a1', 'b1', 'a2'])
    const rest = await drain(m)
    expect(rest.map((x) => x.id)).toEqual(['b2', 'a3', 'b3', 'a4', 'b4'])
    expect(m.done).toBe(true)
    expect(await m.loadMore()).toEqual([])
  })

  it('1 つのアカウントの取得に失敗しても、ほかのアカウントの通知は出す', async () => {
    const a = pages('a', [[n('a1', 50), n('a2', 40)]])
    const broken: MergeSource<N> = { id: 'b', fetch: vi.fn(async () => Promise.reject(new Error('boom'))) }
    const m = new NotificationMerger([a, broken], (x) => x.at)
    expect((await m.loadMore()).map((x) => x.id)).toEqual(['a1', 'a2'])
    expect(m.failed.map((f) => f.id)).toEqual(['b'])
    expect(m.done).toBe(true)
    // 失敗したアカウントは同じまとめの中では再試行しない (作り直して読み直す)
    await m.loadMore()
    expect(broken.fetch).toHaveBeenCalledTimes(1)
  })

  it('すべて失敗・すべて空なら空で終わる', async () => {
    const m = new NotificationMerger<N>([{ id: 'a', fetch: async () => Promise.reject(new Error('x')) }, pages('b', [[]])], (x) => x.at)
    expect(await m.loadMore()).toEqual([])
    expect(m.done).toBe(true)
  })

  it('アカウントのページを必要な分だけ読む (先に読んだ分が残っているアカウントは読まない)', async () => {
    const a = pages('a', [[n('a1', 50)], [n('a2', 49)], [n('a3', 48)]])
    const b = pages('b', [[n('b1', 10)], [n('b2', 5)]])
    const m = new NotificationMerger([a, b], (x) => x.at)
    expect((await m.loadMore()).map((x) => x.id)).toEqual(['a1'])
    expect((await m.loadMore()).map((x) => x.id)).toEqual(['a2'])
    expect(b.calls).toEqual([undefined])
    expect((await drain(m)).map((x) => x.id)).toEqual(['a3', 'b1', 'b2'])
  })

  it('同じ時刻・壊れた時刻でも止まらない', async () => {
    const a = pages('a', [[{ id: 'a1', at: 'bad' }], [n('a2', 1)]])
    const b = pages('b', [[n('b1', 1)]])
    const m = new NotificationMerger([a, b], (x) => x.at)
    const all = await drain(m)
    expect(all.map((x) => x.id).sort()).toEqual(['a1', 'a2', 'b1'])
  })
})

describe('未読の数の合計', () => {
  it('取得できなかったアカウントは数えない', () => {
    expect(totalUnread({ a: 3, b: null, c: 0, d: undefined, e: 2 })).toBe(5)
    expect(totalUnread({})).toBe(0)
  })
})

describe('既読にする時刻', () => {
  it('読み込んだ中で一番新しい時刻 (壊れた値は無視、なければ null)', () => {
    expect(latestIndexedAt([at(10), at(30), 'bad', at(20)])).toBe(at(30))
    expect(latestIndexedAt([])).toBeNull()
    expect(latestIndexedAt(['bad'])).toBeNull()
  })
})
