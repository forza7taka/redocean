/**
 * 投稿タグ (本文の外に付けるタグ) (#96)。
 * app.bsky.feed.post の tags: 最大 8 個、1 個あたり 64 書記素 / 640 バイトまで (lexicon)。
 */
import { RichText } from '@atproto/api'

export const MAX_TAGS = 8
export const MAX_TAG_GRAPHEMES = 64
export const MAX_TAG_BYTES = 640

export type TagProblem = 'empty' | 'tooLong' | 'duplicate' | 'full' | 'space'

const encoder = new TextEncoder()

/** 入力をタグの形に整える (前後の空白と先頭の # を取る) */
export function normalizeTag(input: string): string {
  return input
    .trim()
    .replace(/^[#＃]+/, '')
    .trim()
}

/** タグとして使えるか。使えなければ理由 */
export function tagProblem(tag: string, existing: readonly string[]): TagProblem | null {
  if (!tag) return 'empty'
  // 検索 (「#タグ」) で探せるよう、空白を含むものは受け付けない
  if (/\s/.test(tag)) return 'space'
  if (new RichText({ text: tag }).graphemeLength > MAX_TAG_GRAPHEMES || encoder.encode(tag).length > MAX_TAG_BYTES) return 'tooLong'
  if (existing.some((t) => t.toLowerCase() === tag.toLowerCase())) return 'duplicate'
  if (existing.length >= MAX_TAGS) return 'full'
  return null
}

/** タグを足す。足せないときは理由を返す (一覧はそのまま) */
export function addTag(existing: readonly string[], input: string): { tags: string[]; problem: TagProblem | null } {
  const tag = normalizeTag(input)
  const problem = tagProblem(tag, existing)
  return problem ? { tags: [...existing], problem } : { tags: [...existing, tag], problem: null }
}

/** 投稿レコードの tags から、表示してよいものを取り出す (不正な値は除き、重複なし・最大 8 個) */
export function postTags(record: unknown): string[] {
  const tags = (record as { tags?: unknown } | null | undefined)?.tags
  if (!Array.isArray(tags)) return []
  const out: string[] = []
  for (const t of tags) {
    if (typeof t !== 'string') continue
    const tag = normalizeTag(t)
    if (tagProblem(tag, out)) continue
    out.push(tag)
  }
  return out
}
