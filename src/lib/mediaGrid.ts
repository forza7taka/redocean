/** プロフィールのメディアタブのグリッド表示 (#50) */

export interface MediaThumb {
  /** サムネイルの URL (http(s) のみ。動画でサムネイルがないときは空) */
  thumb: string
  alt: string
  /** 画像の枚数 (動画は 1) */
  count: number
  video: boolean
}

interface EmbedLike {
  $type?: string
  images?: { thumb?: unknown; alt?: unknown }[]
  items?: { $type?: unknown; thumbnail?: unknown; alt?: unknown }[]
  thumbnail?: unknown
  alt?: unknown
  media?: EmbedLike
}

const httpUrl = (v: unknown): string | null => (typeof v === 'string' && /^https?:\/\//i.test(v) ? v : null)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** 投稿の最初の画像 / 動画のサムネイル。メディアがなければ null (引用に添付したメディアも対象) */
export function mediaThumb(post: { embed?: unknown } | null | undefined): MediaThumb | null {
  let e = post?.embed as EmbedLike | undefined
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') e = e.media
  if (!e) return null
  if (e.$type === 'app.bsky.embed.images#view' && e.images?.length) {
    const first = e.images[0]!
    const thumb = httpUrl(first.thumb)
    return thumb ? { thumb, alt: text(first.alt), count: e.images.length, video: false } : null
  }
  // ギャラリー (5 枚以上。#95)
  if (e.$type === 'app.bsky.embed.gallery#view') {
    const items = (e.items ?? []).filter((i) => i.$type === 'app.bsky.embed.gallery#viewImage')
    const thumb = httpUrl(items[0]?.thumbnail)
    return thumb ? { thumb, alt: text(items[0]!.alt), count: items.length, video: false } : null
  }
  if (e.$type === 'app.bsky.embed.video#view') {
    const thumb = httpUrl(e.thumbnail)
    // サムネイルのない動画 (処理中など) も枠だけ表示する
    return { thumb: thumb ?? '', alt: text(e.alt), count: 1, video: true }
  }
  return null
}
