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
  let e = post.embed as
    { $type?: string; media?: { $type?: string }; images?: { alt?: string }[]; items?: { $type?: string; alt?: string }[] } | undefined
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') e = e.media as typeof e
  if (e?.$type === 'app.bsky.embed.images#view') return (e.images ?? []).some((i) => !i.alt?.trim())
  // ギャラリー (5 枚以上。#95)
  if (e?.$type === 'app.bsky.embed.gallery#view')
    return (e.items ?? []).some((i) => i.$type === 'app.bsky.embed.gallery#viewImage' && !i.alt?.trim())
  return false
}

/** 画像・動画が付いた投稿か (引用に添付したメディアも対象) */
export function hasMedia(post: { embed?: { $type?: string } }): boolean {
  let e = post.embed as { $type?: string; media?: { $type?: string } } | undefined
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') e = e.media
  return e?.$type === 'app.bsky.embed.images#view' || e?.$type === 'app.bsky.embed.gallery#view' || e?.$type === 'app.bsky.embed.video#view'
}

/** 投稿に付いた動画の blob の CID (引用に添付した動画も対象)。動画がなければ null */
export function videoCidOf(post: { embed?: { $type?: string } }): string | null {
  let e = post.embed as { $type?: string; media?: { $type?: string }; cid?: unknown } | undefined
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') e = e.media as typeof e
  if (e?.$type !== 'app.bsky.embed.video#view' || typeof e.cid !== 'string') return null
  // CID は base32 の英小文字と数字だけ (URL に入れるため形式を確かめる)
  return /^b[a-z2-7]{20,}$/.test(e.cid) ? e.cid : null
}

/** 動画を保存するときのファイル名 (例: alice.bsky.social-3kxxxxxxxxx2a.mp4) */
export function videoFileName(handle: string, uri: string): string {
  const rkey = uri.split('/').pop() || 'video'
  const safe = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '_')
  return `${safe(handle)}-${safe(rkey)}.mp4`
}
