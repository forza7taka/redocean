/** スレッド表示の補助 (#44 返信の折りたたみ) */
import { AppBskyFeedDefs } from '@atproto/api'

interface ReplyTree {
  replies?: unknown[]
}

/** 読み込み済みの返信の数 (子孫すべて。見られない投稿・ブロックした投稿も 1 件と数える) */
export function countReplies(node: ReplyTree | null | undefined): number {
  let n = 0
  for (const r of node?.replies ?? []) {
    n += 1
    if (AppBskyFeedDefs.isThreadViewPost(r)) n += countReplies(r as ReplyTree)
  }
  return n
}

/** 折りたたんだ返信の一覧 (キーは投稿の URI) を切り替える。新しい Set を返す */
export function toggleCollapsed(set: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}
