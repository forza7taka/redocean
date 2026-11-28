import type { AppBskyFeedPost } from '@atproto/api'

export type PostRecord = AppBskyFeedPost.Record

/**
 * PostView.record (型は unknown) を app.bsky.feed.post のレコードとして取り出す。
 * text が文字列でないものは不正なレコードとして扱わない。
 */
export function recordOf(post: { record?: unknown; value?: unknown } | null | undefined): PostRecord | null {
  const record = (post?.record ?? post?.value) as Partial<PostRecord> | undefined
  if (!record || typeof record !== 'object' || typeof record.text !== 'string') return null
  return record as PostRecord
}

/** ALT (代替テキスト) のない画像を含むか (引用に添付したメディアも対象) */
export function hasImageWithoutAlt(post: { embed?: { $type?: string } }): boolean {
  let e = post.embed as { $type?: string; media?: { $type?: string }; images?: { alt?: string }[] } | undefined
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') e = e.media as typeof e
  if (e?.$type !== 'app.bsky.embed.images#view') return false
  return (e.images ?? []).some((i) => !i.alt?.trim())
}

/** 画像・動画が付いた投稿か (引用に添付したメディアも対象) */
export function hasMedia(post: { embed?: { $type?: string } }): boolean {
  let e = post.embed as { $type?: string; media?: { $type?: string } } | undefined
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') e = e.media
  return e?.$type === 'app.bsky.embed.images#view' || e?.$type === 'app.bsky.embed.video#view'
}
