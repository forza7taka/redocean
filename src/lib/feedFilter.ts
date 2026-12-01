import { mediaThumb } from '@/lib/mediaGrid'
import type { FeedViewPost } from '@/types'

/**
 * ホーム・「すべて」タブの絞り込み (#172。Home+ 型)。
 *
 * 読み込んだ投稿を端末側で絞り込むだけで、サーバには何も送らない。
 * 絞り込みの状態は保存しない (タブごとに、画面を開いている間だけ覚える)。
 */
export type FeedContentFilter = 'all' | 'media' | 'links' | 'quiet'

export const FEED_CONTENT_FILTERS: readonly FeedContentFilter[] = ['all', 'media', 'links', 'quiet']

/** 「たまに投稿する人」とみなす件数の下限 (読み込んだ件数が少ないうちは、この件数まではたまにとみなす) */
export const QUIET_MIN_POSTS = 2
/** 読み込んだ件数に対する割合 (多く読み込むほど、件数の基準を上げる) */
export const QUIET_RATIO = 1 / 50

interface RecordLike {
  facets?: { features?: { $type?: unknown }[] }[]
}
interface EmbedLike {
  $type?: string
  media?: EmbedLike
}

/** 画像・動画を含む (引用に添付したものも含む。#50 のメディアの抽出と同じ判定) */
export function hasMedia(post: FeedViewPost['post']): boolean {
  return mediaThumb(post) !== null
}

/** リンクを含む (リンクカード、または本文中のリンク) */
export function hasLink(post: FeedViewPost['post']): boolean {
  let embed = post.embed as EmbedLike | undefined
  if (embed?.$type === 'app.bsky.embed.recordWithMedia#view') embed = embed.media
  if (embed?.$type === 'app.bsky.embed.external#view') return true
  const record = post.record as RecordLike | undefined
  return (record?.facets ?? []).some((f) => (f.features ?? []).some((x) => x?.$type === 'app.bsky.richtext.facet#link'))
}

/** タイムラインにその項目を流した人 (リポストはリポストした人、それ以外は投稿者) */
export function actorOf(item: FeedViewPost): string {
  const reason = item.reason as { $type?: string; by?: { did?: unknown } } | undefined
  if (reason?.$type === 'app.bsky.feed.defs#reasonRepost' && typeof reason.by?.did === 'string') return reason.by.did
  return item.post.author.did
}

/** 「たまに」とみなす件数の上限 (読み込んだ件数に応じて決める) */
export function quietLimit(total: number): number {
  return Math.max(QUIET_MIN_POSTS, Math.floor(total * QUIET_RATIO))
}

/**
 * 読み込んだ範囲で投稿 (リポストを含む) の少ない人の DID。
 * 同じ投稿の重複は数えない。読み込みが進むと基準も変わるため、表示のたびに数え直す。
 */
export function quietActors(items: readonly FeedViewPost[]): Set<string> {
  const counts = new Map<string, number>()
  const seen = new Set<string>()
  for (const item of items) {
    const actor = actorOf(item)
    const key = `${actor}|${item.post.uri}`
    if (seen.has(key)) continue
    seen.add(key)
    counts.set(actor, (counts.get(actor) ?? 0) + 1)
  }
  const limit = quietLimit(seen.size)
  return new Set([...counts].filter(([, n]) => n <= limit).map(([did]) => did))
}

/** 絞り込みの判定関数を作る (quiet は読み込んだ全体から数える) */
export function feedFilterPredicate(filter: FeedContentFilter, items: readonly FeedViewPost[]): (item: FeedViewPost) => boolean {
  switch (filter) {
    case 'media':
      return (item) => hasMedia(item.post)
    case 'links':
      return (item) => hasLink(item.post)
    case 'quiet': {
      const quiet = quietActors(items)
      return (item) => quiet.has(actorOf(item))
    }
    default:
      return () => true
  }
}
