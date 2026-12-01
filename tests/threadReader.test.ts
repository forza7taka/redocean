import { describe, expect, it, vi } from 'vitest'
import {
  hasSelfThread,
  loadThreadReader,
  MAX_READER_POSTS,
  MAX_READER_REQUESTS,
  READER_DEPTH,
  selfRepliesOf,
  ThreadReaderError,
  type FetchThread,
} from '@/lib/threadReader'
import type { ThreadViewPost } from '@/types'

const A = 'did:plc:author'
const B = 'did:plc:other'

/** 仮のスレッド: uri → { author, parent, createdAt, deleted, blocked } */
interface Spec {
  author: string
  parent?: string
  at?: string
  deleted?: boolean
  blocked?: boolean
}
type Db = Record<string, Spec>

const uriOf = (id: string, author = A) => `at://${author}/app.bsky.feed.post/${id}`

function postView(db: Db, id: string) {
  const s = db[id]!
  const children = Object.keys(db).filter((k) => db[k]!.parent === id)
  return {
    uri: uriOf(id, s.author),
    cid: 'c',
    author: { did: s.author, handle: `${s.author}.test` },
    record: {
      $type: 'app.bsky.feed.post',
      text: id,
      createdAt: s.at ?? `2024-01-01T00:00:${String(Object.keys(db).indexOf(id) % 60).padStart(2, '0')}.000Z`,
      ...(s.parent
        ? { reply: { root: { uri: 'x', cid: 'c' }, parent: { uri: uriOf(s.parent, db[s.parent]?.author ?? A), cid: 'c' } } }
        : {}),
    },
    indexedAt: '2024-01-01T00:00:00.000Z',
    replyCount: children.length,
  }
}

function nodeOf(db: Db, id: string, depth: number, parentHeight: number, withParent = true): unknown {
  const s = db[id]
  if (!s || s.deleted) return { $type: 'app.bsky.feed.defs#notFoundPost', uri: uriOf(id), notFound: true }
  if (s.blocked) return { $type: 'app.bsky.feed.defs#blockedPost', uri: uriOf(id), blocked: true, author: { did: s.author } }
  const node: Record<string, unknown> = { $type: 'app.bsky.feed.defs#threadViewPost', post: postView(db, id) }
  if (withParent && s.parent && parentHeight > 0) node.parent = nodeOf(db, s.parent, 0, parentHeight - 1, true)
  if (depth > 0) {
    node.replies = Object.keys(db)
      .filter((k) => db[k]!.parent === id && !db[k]!.deleted)
      .map((k) => nodeOf(db, k, depth - 1, 0, false))
  }
  return node
}

function fetcher(db: Db) {
  const fn = vi.fn<FetchThread>(async (uri, { depth, parentHeight }) => {
    const id = Object.keys(db).find((k) => uriOf(k, db[k]!.author) === uri)
    if (!id) return { $type: 'app.bsky.feed.defs#notFoundPost', uri, notFound: true }
    return nodeOf(db, id, depth, parentHeight)
  })
  return fn
}

const texts = (r: { posts: { record: unknown }[] }) => r.posts.map((p) => (p.record as { text: string }).text)

function chain(n: number, prefix = 'p'): Db {
  const db: Db = {}
  for (let i = 0; i < n; i++) {
    db[`${prefix}${i}`] = {
      author: A,
      ...(i ? { parent: `${prefix}${i - 1}` } : {}),
      at: new Date(Date.UTC(2024, 0, 1, 0, 0, i)).toISOString(),
    }
  }
  return db
}

describe('スレッドの通し読み (#167)', () => {
  it('作者の連投だけを順に集め、ほかの人の返信は除く', async () => {
    const db: Db = {
      ...chain(4),
      r1: { author: B, parent: 'p0' },
      r2: { author: B, parent: 'p2' },
      r3: { author: A, parent: 'r1' }, // 作者がほかの人に返した返信は含めない
    }
    const r = await loadThreadReader(fetcher(db), uriOf('p0'))
    expect(texts(r)).toEqual(['p0', 'p1', 'p2', 'p3'])
    expect(r.branched).toBe(false)
    expect(r.truncated).toBe(false)
    expect(r.headCut).toBe(false)
  })

  it('途中の投稿から開いても、先頭までさかのぼる', async () => {
    const r = await loadThreadReader(fetcher(chain(5)), uriOf('p3'))
    expect(texts(r)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4'])
  })

  it('ほかの人への返信から始まる連投は、その返信から', async () => {
    const db: Db = { q: { author: B }, ...chain(3) }
    db.p0!.parent = 'q'
    const r = await loadThreadReader(fetcher(db), uriOf('p2'))
    expect(texts(r)).toEqual(['p0', 'p1', 'p2'])
    expect(r.headCut).toBe(false)
  })

  it('作者が途中でほかの人に返信したら、そこで連投は終わる', async () => {
    const db: Db = { ...chain(2), x: { author: B, parent: 'p1' }, y: { author: A, parent: 'x' } }
    const r = await loadThreadReader(fetcher(db), uriOf('p0'))
    expect(texts(r)).toEqual(['p0', 'p1'])
  })

  it('枝分かれでは最初に書かれた方をたどり、枝分かれを知らせる', async () => {
    const db: Db = {
      ...chain(2),
      late: { author: A, parent: 'p1', at: '2024-01-02T00:00:00.000Z' },
      early: { author: A, parent: 'p1', at: '2024-01-01T12:00:00.000Z' },
      early2: { author: A, parent: 'early', at: '2024-01-03T00:00:00.000Z' },
    }
    const r = await loadThreadReader(fetcher(db), uriOf('p0'))
    expect(texts(r)).toEqual(['p0', 'p1', 'early', 'early2'])
    expect(r.branched).toBe(true)
  })

  it('枝分かれの後ろの方から開いたら、開いた枝をたどる', async () => {
    const db: Db = {
      ...chain(2),
      early: { author: A, parent: 'p1', at: '2024-01-01T12:00:00.000Z' },
      late: { author: A, parent: 'p1', at: '2024-01-02T00:00:00.000Z' },
      late2: { author: A, parent: 'late', at: '2024-01-03T00:00:00.000Z' },
    }
    const r = await loadThreadReader(fetcher(db), uriOf('late'))
    expect(texts(r)).toEqual(['p0', 'p1', 'late', 'late2'])
  })

  it('深い連投は、取得の深さの端から取り直して続きを読む', async () => {
    const n = READER_DEPTH * 3 + 5
    const fetch = fetcher(chain(n))
    const r = await loadThreadReader(fetch, uriOf('p0'))
    expect(r.posts).toHaveLength(n)
    expect(r.truncated).toBe(false)
    expect(fetch.mock.calls.length).toBeGreaterThan(1)
    for (const [, opts] of fetch.mock.calls) {
      expect(opts.depth).toBeLessThanOrEqual(1000)
      expect(opts.parentHeight).toBeLessThanOrEqual(1000)
    }
  })

  it('100 件を超える連投も、末尾から開いて全部読める', async () => {
    const r = await loadThreadReader(fetcher(chain(150)), uriOf('p149'))
    expect(r.posts).toHaveLength(150)
    expect(texts(r)[0]).toBe('p0')
  })

  it('件数の上限で打ち切る', async () => {
    const r = await loadThreadReader(fetcher(chain(MAX_READER_POSTS + 20)), uriOf('p0'))
    expect(r.posts).toHaveLength(MAX_READER_POSTS)
    expect(r.truncated).toBe(true)
  })

  it('途中が削除されていたら、前に続きがあるかもしれないことを知らせる', async () => {
    const db = chain(5)
    db.p2!.deleted = true
    const r = await loadThreadReader(fetcher(db), uriOf('p4'))
    expect(texts(r)).toEqual(['p3', 'p4'])
    expect(r.headCut).toBe(true)
    // 先頭から開くと、削除されたところで終わる
    const r2 = await loadThreadReader(fetcher(db), uriOf('p0'))
    expect(texts(r2)).toEqual(['p0', 'p1'])
  })

  it('途中がブロックで見られないときも同じ', async () => {
    const db = chain(4)
    db.p1!.blocked = true
    const r = await loadThreadReader(fetcher(db), uriOf('p3'))
    expect(texts(r)).toEqual(['p2', 'p3'])
    expect(r.headCut).toBe(true)
  })

  it('開いた投稿が見られないときはエラー', async () => {
    const db = chain(2)
    db.p1!.blocked = true
    await expect(loadThreadReader(fetcher(db), uriOf('p1'))).rejects.toMatchObject({ reason: 'blocked' })
    await expect(loadThreadReader(fetcher(db), uriOf('none'))).rejects.toBeInstanceOf(ThreadReaderError)
  })

  it('循環した応答でも止まる', async () => {
    // AppView が壊れた応答を返した場合: p1 の返信に p0 が入っている
    const p0 = nodeOf(chain(2), 'p0', 2, 0) as ThreadViewPost
    const p1 = p0.replies![0] as ThreadViewPost
    ;(p1 as { replies: unknown[] }).replies = [
      { ...p0, post: { ...p0.post, record: { ...(p0.post.record as object), reply: { parent: { uri: p1.post.uri } } } } },
    ]
    const r = await loadThreadReader(async () => p0, p0.post.uri)
    expect(texts(r)).toEqual(['p0', 'p1'])
  })

  it('続きの取り直しに失敗したら、そこまでを返し、読み込めなかったことを知らせる', async () => {
    const db = chain(READER_DEPTH + 10)
    const base = fetcher(db)
    let count = 0
    const r = await loadThreadReader(async (uri, opts) => {
      if (count++ > 0) throw new Error('network')
      return base(uri, opts)
    }, uriOf('p0'))
    expect(r.posts.length).toBe(READER_DEPTH + 1)
    expect(r.incomplete).toBe(true)
    expect(r.truncated).toBe(false)
  })

  it('さかのぼる取り直しに失敗したときも知らせる (削除・ブロックとは区別する)', async () => {
    const db = chain(5)
    const base = fetcher(db)
    let count = 0
    // 1 回目は親を 1 つだけ返す (さかのぼれる数の端)、2 回目は失敗
    const r = await loadThreadReader(async (uri, opts) => {
      if (count++ > 0) throw new Error('network')
      return base(uri, { ...opts, parentHeight: 1 })
    }, uriOf('p4'))
    expect(texts(r)).toEqual(['p3', 'p4'])
    expect(r.incomplete).toBe(true)
    expect(r.headCut).toBe(false)
  })

  it('取り直したら削除されていたときは、失敗とは扱わない', async () => {
    const db = chain(READER_DEPTH + 5)
    const base = fetcher(db)
    let count = 0
    const r = await loadThreadReader(async (uri, opts) => {
      if (count++ > 0) return { $type: 'app.bsky.feed.defs#notFoundPost', uri, notFound: true }
      return base(uri, opts)
    }, uriOf('p0'))
    expect(r.posts.length).toBe(READER_DEPTH + 1)
    expect(r.incomplete).toBe(false)
  })

  it('上限の件数まで、取得の回数の上限に届かずに読める', async () => {
    const fetch = fetcher(chain(MAX_READER_POSTS))
    const r = await loadThreadReader(fetch, uriOf('p0'))
    expect(r.posts).toHaveLength(MAX_READER_POSTS)
    expect(r.truncated).toBe(false)
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(MAX_READER_REQUESTS)
  })

  it('通し読みの入口を出すかの判定', () => {
    const db: Db = { ...chain(2), solo: { author: A }, r: { author: B, parent: 'solo' } }
    expect(hasSelfThread(nodeOf(db, 'p0', 2, 2) as ThreadViewPost)).toBe(true)
    expect(hasSelfThread(nodeOf(db, 'p1', 2, 2) as ThreadViewPost)).toBe(true)
    expect(hasSelfThread(nodeOf(db, 'solo', 2, 2) as ThreadViewPost)).toBe(false)
    expect(hasSelfThread(null)).toBe(false)
    expect(selfRepliesOf(nodeOf(db, 'solo', 2, 2) as ThreadViewPost, A)).toEqual([])
  })
})
