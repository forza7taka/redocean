import { feedItemKey } from '@/lib/useFeed'

/**
 * フィードの既読位置 (TODO #64)。
 * 時系列のフィード (Following・リスト) で、どこまで読んだかを端末に覚える。
 */
export interface ReadMarker {
  /** 読んだ中で最も新しいアイテムのキー (feedItemKey) */
  key: string
  /** そのアイテムの並び順の日時 (リポストはリポストした日時) */
  sortAt: string
}

interface MarkerItem {
  post: { uri: string; indexedAt: string }
  reason?: { $type?: string; by?: { did: string }; indexedAt?: string }
}

/** タイムラインの並び順に使われる日時 (リポストはリポストした日時、それ以外は投稿の indexedAt) */
export function sortAtOf(item: MarkerItem): string {
  const reasonAt = item.reason?.indexedAt
  return typeof reasonAt === 'string' ? reasonAt : item.post.indexedAt
}

function timeOf(iso: string): number {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? 0 : t
}

export function markerOf(item: MarkerItem): ReadMarker {
  return { key: feedItemKey(item), sortAt: sortAtOf(item) }
}

/** 既読位置より古い (または既読位置そのもの) アイテムか */
export function isRead(item: MarkerItem, marker: ReadMarker): boolean {
  return feedItemKey(item) === marker.key || timeOf(sortAtOf(item)) <= timeOf(marker.sortAt)
}

/**
 * 「ここまで読みました」の区切りを入れる位置 (最初の既読アイテムの添字)。
 * 既読位置がない・読み込んだ範囲に既読アイテムがないときは -1。
 */
export function dividerIndex(items: readonly MarkerItem[], marker: ReadMarker | null): number {
  if (!marker) return -1
  return items.findIndex((item) => isRead(item, marker))
}

/**
 * 未読の件数。読み込んだ範囲に既読アイテムがなければ、読み込んだ件数 (以上) になる。
 * `more` は「まだ先に未読があるかもしれない」(区切りが見つかっていない)。
 */
export function unreadCount(items: readonly MarkerItem[], marker: ReadMarker | null): { count: number; more: boolean } {
  if (!marker) return { count: 0, more: false }
  const i = dividerIndex(items, marker)
  return i < 0 ? { count: items.length, more: true } : { count: i, more: false }
}

/**
 * 既読位置を進める。
 * 既読位置のすぐ上 (古い未読) から新しい方へ、見たアイテムが途切れずに続く範囲だけを既読にする。
 * 上から読み下ろしても、「前回の続きから」で下から読み上げても、読み飛ばした投稿は既読にならない。
 * 既読位置がまだなければ、見た中で最も新しいアイテムを既読位置にする。
 * 進まないときは null を返す。
 */
export function advanceMarker(
  items: readonly MarkerItem[],
  marker: ReadMarker | null,
  isSeen: (item: MarkerItem) => boolean,
): ReadMarker | null {
  if (!marker) {
    const first = items.find(isSeen)
    return first ? markerOf(first) : null
  }
  const d = dividerIndex(items, marker)
  const start = d >= 0 ? d - 1 : items.length - 1
  let next: MarkerItem | null = null
  for (let i = start; i >= 0 && isSeen(items[i]); i--) next = items[i]
  if (!next || timeOf(sortAtOf(next)) <= timeOf(marker.sortAt)) return null
  return markerOf(next)
}

/** 画面で見た範囲 (ページ全体の座標) */
export interface SeenRange {
  top: number
  bottom: number
}

/**
 * 前回の確認から今回までにスクロールで通り過ぎた範囲。
 * 速くスクロールして確認の間に通り過ぎた投稿も見たことにする。
 * ボタンで移動した直後 (jumped) は、通り過ぎた範囲を含めない。
 */
export function passedRange(prev: SeenRange | null, current: SeenRange, jumped: boolean): SeenRange {
  if (!prev || jumped) return current
  return { top: Math.min(prev.top, current.top), bottom: Math.max(prev.bottom, current.bottom) }
}

/** 要素 (ページ全体の座標の top / bottom) が範囲に少しでも入っているか */
export function overlaps(el: SeenRange, range: SeenRange): boolean {
  return el.bottom > range.top && el.top < range.bottom
}
