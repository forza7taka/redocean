/**
 * スレッドの通し読み (#167): 作者の連投 (作者が自分の投稿に続けて返した返信) だけを順に集める。
 *
 * - 上へ: 開いた投稿から、親が同じ作者である限りさかのぼる (ほかの人の投稿・削除・ブロックで止まる)。
 * - 下へ: 作者が自分に直接返した返信をたどる。枝分かれ (作者の返信が 2 つ以上) では最初に書かれたものを選ぶ。
 * - getPostThread の depth / parentHeight の上限は lexicon で 1000。返信の多いスレッドで応答が大きくならないよう
 *   depth は小さめにし、続きがありそうなら、その投稿を起点に取り直す。
 */
import { AppBskyFeedDefs } from '@atproto/api'
import type { PostView, ThreadViewPost } from '@/types'

/** 1 回の取得でたどる返信の深さ (lexicon の上限は 1000) */
export const READER_DEPTH = 30
/** 1 回の取得でさかのぼる親の数 (lexicon の上限 1000。親は 1 本道なので大きくても応答は膨らまない) */
export const READER_PARENT_HEIGHT = 1000
/** 集める投稿の上限 */
export const MAX_READER_POSTS = 1000
/** 取得の回数の上限 */
export const MAX_READER_REQUESTS = 40

export type FetchThread = (uri: string, opts: { depth: number; parentHeight: number }) => Promise<unknown>

export interface ThreadReaderResult {
  posts: PostView[]
  /** 先頭の投稿より前に、作者の投稿が削除・ブロックなどで見られない */
  headCut: boolean
  /** 途中で作者の返信が枝分かれしていた (最初に書かれた方をたどった) */
  branched: boolean
  /** 件数・取得回数の上限で打ち切った */
  truncated: boolean
}

export class ThreadReaderError extends Error {
  constructor(readonly reason: 'notFound' | 'blocked') {
    super(reason)
  }
}

const isThread = (v: unknown): v is ThreadViewPost => AppBskyFeedDefs.isThreadViewPost(v)

function createdAtOf(post: PostView): string {
  const at = (post.record as { createdAt?: unknown } | undefined)?.createdAt
  return typeof at === 'string' ? at : post.indexedAt
}

/** 返信先 (record.reply.parent.uri)。返信でなければ null */
function replyParentUri(post: PostView): string | null {
  const uri = (post.record as { reply?: { parent?: { uri?: unknown } } } | undefined)?.reply?.parent?.uri
  return typeof uri === 'string' ? uri : null
}

/** 作者が post に直接返した返信 (古い順) */
export function selfRepliesOf(node: ThreadViewPost, author: string): ThreadViewPost[] {
  return ((node.replies ?? []) as unknown[])
    .filter((r): r is ThreadViewPost => isThread(r))
    .filter((r) => r.post.author.did === author && replyParentUri(r.post) === node.post.uri)
    .sort((a, b) => createdAtOf(a.post).localeCompare(createdAtOf(b.post)) || a.post.uri.localeCompare(b.post.uri))
}

/** 通し読みに意味があるか (同じ作者の親か、作者が自分に返した返信がある) */
export function hasSelfThread(node: ThreadViewPost | null | undefined): boolean {
  if (!node) return false
  const author = node.post.author.did
  const parent = node.parent
  if (isThread(parent) && parent.post.author.did === author) return true
  return selfRepliesOf(node, author).length > 0
}

export async function loadThreadReader(fetchThread: FetchThread, uri: string): Promise<ThreadReaderResult> {
  let requests = 0
  const fetchNode = async (target: string, depth: number, parentHeight: number): Promise<unknown> => {
    requests++
    return fetchThread(target, { depth, parentHeight })
  }

  const first = await fetchNode(uri, READER_DEPTH, READER_PARENT_HEIGHT)
  if (!isThread(first)) throw new ThreadReaderError(AppBskyFeedDefs.isBlockedPost(first) ? 'blocked' : 'notFound')
  const author = first.post.author.did
  const seen = new Set<string>([first.post.uri])
  let truncated = false
  let headCut = false
  let branched = false

  // ---- 上へ ----
  const before: PostView[] = []
  let cur: ThreadViewPost = first
  for (;;) {
    let parent: unknown = cur.parent
    if (parent === undefined && replyParentUri(cur.post)) {
      // 親を取り切れていない (さかのぼれる数の上限)。この投稿を起点に取り直す
      if (requests >= MAX_READER_REQUESTS) {
        truncated = true
        break
      }
      const again = await fetchNode(cur.post.uri, 0, READER_PARENT_HEIGHT).catch(() => null)
      parent = isThread(again) ? again.parent : undefined
      if (parent === undefined) {
        headCut = true
        break
      }
    }
    if (parent === undefined) break
    if (!isThread(parent)) {
      // 削除・ブロック・見られない親。作者のものかは分からないので、続きがあるかもしれないことだけ伝える
      headCut = true
      break
    }
    if (parent.post.author.did !== author) break
    if (seen.has(parent.post.uri) || before.length + 1 >= MAX_READER_POSTS) {
      truncated = !seen.has(parent.post.uri)
      break
    }
    seen.add(parent.post.uri)
    before.unshift(parent.post)
    cur = parent
  }

  // ---- 下へ ----
  const after: PostView[] = []
  const fetchedRoots = new Set<string>([first.post.uri])
  let node: ThreadViewPost = first
  while (!truncated) {
    let candidates = selfRepliesOf(node, author).filter((r) => !seen.has(r.post.uri))
    if (candidates.length === 0 && (node.post.replyCount ?? 0) > 0 && !fetchedRoots.has(node.post.uri)) {
      // 取得した深さの端。この投稿を起点に続きを取り直す
      if (requests >= MAX_READER_REQUESTS) {
        truncated = true
        break
      }
      fetchedRoots.add(node.post.uri)
      const again = await fetchNode(node.post.uri, READER_DEPTH, 0).catch(() => null)
      if (!isThread(again)) break
      node = again
      candidates = selfRepliesOf(node, author).filter((r) => !seen.has(r.post.uri))
    }
    if (candidates.length === 0) break
    if (candidates.length > 1) branched = true
    if (before.length + 1 + after.length >= MAX_READER_POSTS) {
      truncated = true
      break
    }
    const next = candidates[0]!
    seen.add(next.post.uri)
    after.push(next.post)
    node = next
  }

  return { posts: [...before, first.post, ...after], headCut, branched, truncated }
}
