/**
 * 自分の投稿に付ける内容ラベル (自己ラベル) (#100)。
 * app.bsky.feed.post の labels (com.atproto.label.defs#selfLabels) に書く。
 * 公式アプリと同じく、画像・動画を付けたときだけ選べる。
 * - 成人向け (どれか 1 つ): sexual (きわどい)・nudity (性的でないヌード)・porn (性的な行為・性的なヌード)
 * - その他: graphic-media (暴力・流血などの刺激の強いメディア)。成人向けと同時に付けられる
 */
import type { $Typed, ComAtprotoLabelDefs } from '@atproto/api'

export const ADULT_LABELS = ['sexual', 'nudity', 'porn'] as const
export type AdultLabel = (typeof ADULT_LABELS)[number]
export const GRAPHIC_LABEL = 'graphic-media'

export interface ContentLabels {
  adult: AdultLabel | null
  graphic: boolean
}

export const NO_LABELS: ContentLabels = { adult: null, graphic: false }

export function isAdultLabel(v: unknown): v is AdultLabel {
  return typeof v === 'string' && (ADULT_LABELS as readonly string[]).includes(v)
}

/** 付けるラベルの値 (付けた順) */
export function labelValues(labels: ContentLabels): string[] {
  const out: string[] = []
  if (labels.adult && isAdultLabel(labels.adult)) out.push(labels.adult)
  if (labels.graphic) out.push(GRAPHIC_LABEL)
  return out
}

/** 投稿レコードの labels。メディアがない・ラベルがないときは undefined (書かない) */
export function buildSelfLabels(labels: ContentLabels, hasMedia: boolean): $Typed<ComAtprotoLabelDefs.SelfLabels> | undefined {
  if (!hasMedia) return undefined
  const values = labelValues(labels)
  if (!values.length) return undefined
  return { $type: 'com.atproto.label.defs#selfLabels', values: values.map((val) => ({ val })) }
}

/** 付け忘れの注意を出すか (メディアがあり、ラベルが 1 つもないとき。投稿は止めない) */
export function shouldRemindLabels(labels: ContentLabels, hasMedia: boolean): boolean {
  return hasMedia && labelValues(labels).length === 0
}
