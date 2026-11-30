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
