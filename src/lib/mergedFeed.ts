import type { FeedPage } from '@/lib/useFeed'
import type { FeedViewPost } from '@/types'

/**
 * 保存したフィード (タイムライン・カスタムフィード・リスト) をまとめた「全部入り」フィード。
 *
 * それぞれのフィードを別々のカーソルで読み進め、時刻の新しい順にマージする。
 * 同じ投稿は (別のフィードから来ても、リポストでも) 最初の 1 件だけを表示する。
 *
 * 時刻順に正しく並べるため、「まだ読んでいない続きの投稿がこれより新しいことはない」と言える範囲
 * (読み込み済みで最も古い時刻のうち、いちばん新しいもの) までを 1 ページとして出す。
 * カスタムフィードは時刻順でないことがあるので、読み込み済みの最も古い時刻を使う。
 */

/** 1 つのフィードの続きを取得する */
export type SourceFetch = (cursor?: string) => Promise<FeedPage<FeedViewPost>>

export interface MergedFeedOptions {
  /** 1 ページで出す件数の目安 (これだけ集まるまで、足りないフィードを読み足す) */
  pageSize?: number
  /** 1 ページあたり読み足す回数の上限 (取得の回数が増えすぎないように) */
  maxRounds?: number
  /** 保持する読み込み状態の数 (新着確認は別の状態で行うため) */
  maxStates?: number
}

interface SourceState {
  fetch: SourceFetch
  cursor?: string
  buffer: FeedViewPost[]
  done: boolean
  started: boolean
}

interface MergeState {
  sources: SourceState[]
  seen: Set<string>
  page: number
}

/** 並べ替えに使う時刻 (リポストはリポストした時刻) */
export function sortTime(item: FeedViewPost): number {
  const reason = item.reason as { indexedAt?: unknown } | undefined
  const at = typeof reason?.indexedAt === 'string' ? reason.indexedAt : item.post.indexedAt
  const t = Date.parse(at)
  return Number.isNaN(t) ? 0 : t
}

/** 読み込み済みの中で最も古い時刻 (続きはこれより新しくならないとみなす) */
function frontier(s: SourceState): number {
  let min = Infinity
  for (const item of s.buffer) min = Math.min(min, sortTime(item))
  return min
}

/** いま出しても順序が崩れない境目の時刻。これ以上新しいものは出してよい */
export function safeThreshold(sources: readonly { buffer: FeedViewPost[]; done: boolean }[]): number {
  let threshold = -Infinity
  for (const s of sources) {
    if (s.done) continue
    // まだ何も読んでいないフィードがあれば、何も出せない
    if (!s.buffer.length) return Infinity
    threshold = Math.max(threshold, frontier(s as SourceState))
  }
  return threshold
}

/**
 * 複数のフィードを時刻順にまとめる fetchPage を作る (useFeed にそのまま渡せる)。
 * cursor を渡さない呼び出し (最初の読み込み・新着の確認) は、それぞれ新しい読み込み状態を作る。
 */
export function createMergedFeed(sources: readonly SourceFetch[], options: MergedFeedOptions = {}) {
  const pageSize = options.pageSize ?? 20
  const maxRounds = options.maxRounds ?? 3
  const maxStates = options.maxStates ?? 3
  const states = new Map<number, MergeState>()
  let nextId = 0

  async function fill(state: MergeState, targets: SourceState[]) {
    const results = await Promise.allSettled(
      targets.map(async (s) => {
        const res = await s.fetch(s.cursor)
        s.started = true
        s.buffer.push(...res.items)
        s.cursor = res.cursor
        s.done = !res.cursor || res.items.length === 0
      }),
    )
    // 失敗したフィードは、この読み込みでは飛ばす (ほかのフィードは表示する)
    results.forEach((r, i) => {
      if (r.status === 'rejected') targets[i].done = true
    })
    const failed = results.filter((r) => r.status === 'rejected')
    if (failed.length && failed.length === results.length && state.sources.every((s) => s.done && !s.buffer.length)) {
      throw (failed[0] as PromiseRejectedResult).reason
    }
  }

  function take(state: MergeState, threshold: number): FeedViewPost[] {
    const out: FeedViewPost[] = []
    for (const s of state.sources) {
      const keep: FeedViewPost[] = []
      for (const item of s.buffer) {
        if (sortTime(item) >= threshold) out.push(item)
        else keep.push(item)
      }
      s.buffer = keep
    }
    out.sort((a, b) => sortTime(b) - sortTime(a))
    const result: FeedViewPost[] = []
    for (const item of out) {
      if (state.seen.has(item.post.uri)) continue
      state.seen.add(item.post.uri)
      result.push(item)
    }
    return result
  }

  async function fetchPage(cursor?: string): Promise<FeedPage<FeedViewPost>> {
    let id: number
    let state: MergeState | undefined
    const m = cursor ? /^m(\d+)\.\d+$/.exec(cursor) : null
    if (m && states.has(Number(m[1]))) {
      id = Number(m[1])
      state = states.get(id)!
    } else {
      id = nextId++
      state = {
        sources: sources.map((fetch) => ({ fetch, buffer: [], done: false, started: false })),
        seen: new Set(),
        page: 0,
      }
      states.set(id, state)
      // 古い状態は捨てる
      while (states.size > maxStates) states.delete(states.keys().next().value as number)
    }

    const items: FeedViewPost[] = []
    // 重複ばかりで 0 件のときは、useFeed が終わりと判断しないよう、もう少し読み足す
    for (let round = 0; round < maxRounds || (!items.length && round < maxRounds * 3); round++) {
      // まだ読んでいない / 読み込み済みが尽きたフィード、境目を決めているフィードを読み足す
      const threshold = safeThreshold(state.sources)
      const targets = state.sources.filter((s) => !s.done && (!s.buffer.length || (round > 0 && frontier(s) === threshold)))
      if (targets.length) await fill(state, targets)
      const allDone = state.sources.every((s) => s.done)
      items.push(...take(state, allDone ? -Infinity : safeThreshold(state.sources)))
      if (items.length >= pageSize || allDone) break
    }
    const finished = state.sources.every((s) => s.done && !s.buffer.length)
    if (finished) {
      states.delete(id)
      return { items, cursor: undefined }
    }
    state.page++
    return { items, cursor: `m${id}.${state.page}` }
  }

  return fetchPage
}

/** まとめるフィードの数の上限 (1 ページごとにそれぞれを取得するため) */
export const MERGED_FEED_MAX_SOURCES = 10

/** ホームのタブの id (保存済みフィードの id と重ならないもの) */
export const MERGED_TAB_ID = 'redocean:merged'
