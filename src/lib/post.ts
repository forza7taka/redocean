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
