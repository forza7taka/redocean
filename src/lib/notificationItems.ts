/** 通知の一覧の表示に使う判定 (デッキの通知の列で使う。通知画面と同じ判定) */

/** 投稿そのものを表示する通知の種類 (返信・メンション・引用・購読中のユーザーの投稿) */
export const POST_REASONS = ['reply', 'mention', 'quote', 'subscribed-post']
export const isPostReason = (reason: string) => POST_REASONS.includes(reason)

const ICONS: Record<string, string> = {
  like: 'mdi-heart',
  'like-via-repost': 'mdi-heart',
  repost: 'mdi-repeat',
  'repost-via-repost': 'mdi-repeat',
  follow: 'mdi-account-plus',
  'starterpack-joined': 'mdi-account-group',
  verified: 'mdi-check-decagram',
  unverified: 'mdi-alert-decagram-outline',
}
export const notificationIcon = (reason: string) => ICONS[reason] ?? 'mdi-bell-outline'
export const notificationColor = (reason: string) =>
  reason.startsWith('like') ? 'error' : reason.startsWith('repost') ? 'success' : 'primary'

interface NotificationLike {
  uri: string
  reason: string
  reasonSubject?: string
  author: { did?: string; viewer?: { muted?: boolean; blocking?: string } }
}

/** 投稿の内容を取得する必要がある URI (取得済みは除く。getPosts は 25 件ずつ) */
export function urisToHydrate(list: readonly NotificationLike[], known: (uri: string) => boolean): string[] {
  const uris = new Set<string>()
  for (const n of list) {
    if (isPostReason(n.reason)) uris.add(n.uri)
    else if (n.reasonSubject?.includes('/app.bsky.feed.post/')) uris.add(n.reasonSubject)
  }
  return [...uris].filter((u) => !known(u))
}

/**
 * ミュート・ブロック中のユーザーからの通知は表示しない。
 * hidden は通知の画面でその場でミュート・ブロックした相手 (#109。同じ相手の他の通知もまとめて隠す)
 */
export function visibleNotifications<T extends NotificationLike>(list: readonly T[], hidden?: ReadonlySet<string>): T[] {
  return list.filter((n) => !n.author.viewer?.muted && !n.author.viewer?.blocking && !(n.author.did && hidden?.has(n.author.did)))
}

/** 通知の画面の種類のタブ (#126)。listNotifications の reasons に渡す。all は絞り込まない */
export const NOTIFICATION_FILTERS = {
  all: null,
  replies: ['reply', 'quote'],
  mentions: ['mention'],
  follows: ['follow'],
  subscribed: ['subscribed-post'],
} as const satisfies Record<string, readonly string[] | null>
export type NotificationFilter = keyof typeof NOTIFICATION_FILTERS
export const NOTIFICATION_FILTER_KEYS = Object.keys(NOTIFICATION_FILTERS) as NotificationFilter[]

/** 種類のタブで絞る。サーバが reasons を無視して返しても、ほかの種類を出さない */
export function filterByReason<T extends { reason: string }>(list: readonly T[], filter: NotificationFilter): T[] {
  const reasons: readonly string[] | null = NOTIFICATION_FILTERS[filter]
  return reasons ? list.filter((n) => reasons.includes(n.reason)) : [...list]
}

/** 1 件にまとめる通知の種類 (#114)。同じ種類・同じ対象 (reasonSubject) のものをまとめる */
export const GROUPABLE_REASONS = ['like', 'like-via-repost', 'repost', 'repost-via-repost']
export const isGroupableReason = (reason: string) => GROUPABLE_REASONS.includes(reason)
/**
 * まとめる時間の幅。まとまりの中で一番新しい通知から、これより前の通知は別のまとまりにする
 * (何日も前のいいねが、今日のいいねに混ざらないように。公式アプリの以前の端末側のまとめと同じ 48 時間)
 */
export const NOTIFICATION_GROUP_WINDOW_MS = 48 * 60 * 60 * 1000

interface GroupableNotification {
  uri: string
  reason: string
  reasonSubject?: string
  indexedAt: string
  author: { did: string }
}

/** まとめた通知。items は元の並び (新しい順)、authors は同じ人を 1 回だけ (新しい順) */
export interface NotificationGroup<T extends GroupableNotification> {
  /** 一覧の key。まとまりの中で一番新しい通知の URI (続きを読んで古い通知が加わっても変わらない) */
  key: string
  reason: string
  reasonSubject?: string
  /** 一番新しい通知 (時刻・既読などの表示に使う) */
  latest: T
  items: T[]
  authors: T['author'][]
}

/**
 * 同じ投稿への「いいね」「リポスト」(via-repost を含む) を 1 件にまとめる (#114)。
 * getGroupedNotifications (unspecced) は使わず、listNotifications で読んだ一覧を端末でまとめる。
 * 読み込んだ全ページをまとめて渡すので、ページの境目でまとまりが割れない。
 * enabled が false なら、すべて 1 件ずつのまとまりにする (表示を同じ形で扱うため)
 */
export function groupNotifications<T extends GroupableNotification>(
  list: readonly T[],
  { enabled = true, windowMs = NOTIFICATION_GROUP_WINDOW_MS }: { enabled?: boolean; windowMs?: number } = {},
): NotificationGroup<T>[] {
  const groups: NotificationGroup<T>[] = []
  /** 種類と対象 → 加えられるまとまりと、その中で一番新しい時刻 (読める時刻のうち最初のもの) */
  const open = new Map<string, { group: NotificationGroup<T>; newest: number }>()
  const single = (n: T): NotificationGroup<T> => ({
    key: n.uri,
    reason: n.reason,
    reasonSubject: n.reasonSubject,
    latest: n,
    items: [n],
    authors: [n.author],
  })
  for (const n of list) {
    if (!enabled || !n.reasonSubject || !isGroupableReason(n.reason)) {
      groups.push(single(n))
      continue
    }
    const key = `${n.reason}\n${n.reasonSubject}`
    const time = Date.parse(n.indexedAt)
    const current = open.get(key)
    // 幅はまとまりの一番新しい通知から測る (古い通知が加わっても延ばさない。数珠つなぎで何日分もまとまらないように)。
    // 時刻が読めないときは幅を問わずにまとめる
    if (current && (Number.isNaN(time) || Number.isNaN(current.newest) || current.newest - time <= windowMs)) {
      const g = current.group
      g.items.push(n)
      if (!g.authors.some((a) => a.did === n.author.did)) g.authors.push(n.author)
      if (Number.isNaN(current.newest)) current.newest = time
      continue
    }
    const g = single(n)
    groups.push(g)
    open.set(key, { group: g, newest: time })
  }
  return groups
}

/** 「フォロー中の人だけ」(#114)。自分がフォローしている人からの通知だけを残す */
export function fromFollowing<T extends { author: { viewer?: { following?: string } } }>(list: readonly T[]): T[] {
  return list.filter((n) => !!n.author.viewer?.following)
}

/**
 * まとめた通知の文に出す名前と、残りの人数。
 * 2 人までは名前を並べ、3 人以上は先頭の 2 人と「ほか n 人」にする
 */
export function groupNames<A>(authors: readonly A[], max = 2): { shown: A[]; others: number } {
  if (authors.length <= max) return { shown: [...authors], others: 0 }
  return { shown: authors.slice(0, max), others: authors.length - max }
}
