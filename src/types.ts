// アプリ全体で使う型 (@atproto/api の生成型の再エクスポートと、アプリ固有の型)
import type {
  AppBskyActorDefs,
  AppBskyFeedDefs,
  AppBskyNotificationListNotifications,
  AtpSessionData,
  ChatBskyActorDefs,
} from '@atproto/api'

export type PostView = AppBskyFeedDefs.PostView
export type FeedViewPost = AppBskyFeedDefs.FeedViewPost
export type ThreadViewPost = AppBskyFeedDefs.ThreadViewPost
export type GeneratorView = AppBskyFeedDefs.GeneratorView
export type ProfileView = AppBskyActorDefs.ProfileView
export type ProfileViewBasic = AppBskyActorDefs.ProfileViewBasic
export type ProfileViewDetailed = AppBskyActorDefs.ProfileViewDetailed
export type AnyProfileView = ProfileViewBasic | ProfileView | ProfileViewDetailed
/** DM のメンバー (chat.bsky.actor.defs#profileViewBasic) */
export type ChatProfileView = ChatBskyActorDefs.ProfileViewBasic
export type SavedFeed = AppBskyActorDefs.SavedFeed
export type Notification = AppBskyNotificationListNotifications.Notification

/** 端末に保存するログイン済みアカウント (パスワードは持たない) */
export interface Account {
  did: string
  handle: string
  service: string
  displayName?: string
  avatar?: string
  /** アプリパスワードでログインしたときのセッション */
  session?: AtpSessionData
  /** OAuth でログインしている (トークンは OAuth クライアントが IndexedDB に保存する) */
  oauth?: boolean
}

/** ログイン中 (アプリパスワードまたは OAuth) のアカウントか */
export function isSignedIn(account: Pick<Account, 'session' | 'oauth'> | null | undefined): boolean {
  return Boolean(account?.session || account?.oauth)
}

export interface PushPrefs {
  enable: boolean
  follow: boolean
  repost: boolean
  reply: boolean
  like: boolean
  mention: boolean
  quote: boolean
}

export interface AccountPrefs {
  color: string | null
  postLangs: string[]
  push: PushPrefs
}

export type Handed = 'right' | 'left'
export type { AppLocale } from '@/lang/locales'

/** 画像表示用 (images#viewImage と gallery#viewImage の共通形) */
export interface DisplayImage {
  thumb: string
  fullsize: string
  alt: string
  aspectRatio?: { width: number; height: number }
}

/** XRPC エラーなど、status / error / message を持ちうる例外 */
export interface ErrorLike {
  status?: number
  error?: string
  message?: string
  response?: { data?: { message?: string } }
}

export function asError(e: unknown): ErrorLike {
  return typeof e === 'object' && e !== null ? (e as ErrorLike) : { message: String(e) }
}
