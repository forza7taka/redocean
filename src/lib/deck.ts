import { AppBskyFeedDefs } from '@atproto/api'
import type { Agent } from '@atproto/api'
import type { FeedPage } from '@/lib/useFeed'
import type { FeedViewPost } from '@/types'

/**
 * マルチカラム (デッキ) 表示の列の設定。
 *
 * この端末にアカウントごとに保存する (settings.deck[did])。
 * 検索語や見ているユーザーは公開したくないこともあるため、設定の同期 (公開レコード) には含めない。
 */
export type DeckColumnType =
  | 'timeline'
  | 'feed'
  | 'list'
  | 'notifications'
  | 'author'
  | 'search'
  /** 自分がいいねした投稿 (#165) */
  | 'likes'
  /** ブックマーク (#165。features.bookmarks) */
  | 'bookmarks'
  /** チャットの会話の一覧 (#165。features.chat) */
  | 'chat'
  /** 画像・動画だけのギャラリー (#165)。元は Following・フィード / リスト (uri)・ユーザー (actor) */
  | 'media'
export type DeckWidth = 'narrow' | 'medium' | 'wide'
export type DeckSearchSort = 'latest' | 'top'

export interface DeckColumn {
  id: string
  type: DeckColumnType
  width: DeckWidth
  /** feed: フィードジェネレータの at:// URI / list: リストの at:// URI / media: 元のフィードまたはリスト (なければ Following) */
  uri?: string
  /** author: ハンドルまたは DID / media: 元のユーザー */
  actor?: string
  /** search: 検索語 */
  query?: string
  /** search: 並び順 */
  sort?: DeckSearchSort
}

export const DECK_TYPES: readonly DeckColumnType[] = [
  'timeline',
  'feed',
  'list',
  'notifications',
  'author',
  'search',
  'likes',
  'bookmarks',
  'chat',
  'media',
]

/** 列の種類ごとに必要な任意機能 (オフのときは追加の候補に出さず、残った列は中身を表示しない) */
export const DECK_TYPE_FEATURE: Partial<Record<DeckColumnType, 'bookmarks' | 'chat'>> = { bookmarks: 'bookmarks', chat: 'chat' }

/** 列の種類が使えるか (必要な任意機能がオンか) */
export function deckTypeEnabled(type: DeckColumnType, features: Readonly<Record<string, boolean>>): boolean {
  const key = DECK_TYPE_FEATURE[type]
  return !key || features[key] !== false
}
export const DECK_WIDTHS: readonly DeckWidth[] = ['narrow', 'medium', 'wide']
/** 列の幅 (px) */
export const DECK_WIDTH_PX: Record<DeckWidth, number> = { narrow: 300, medium: 360, wide: 460 }
/** 列の数の上限 (同時に取得する数を抑える) */
export const DECK_MAX_COLUMNS = 10
/** 検索語の長さの上限 (lexicon に上限はないため、端末に保存する量を抑える目安) */
export const DECK_MAX_QUERY = 300

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const FEED_URI = /^at:\/\/[^/\s]+\/app\.bsky\.feed\.generator\/[^/\s]+$/
const LIST_URI = /^at:\/\/[^/\s]+\/app\.bsky\.graph\.list\/[^/\s]+$/
/** ハンドル (example.bsky.social) または DID (did:plc:…) */
const ACTOR = /^(did:[a-z]+:[a-zA-Z0-9._:%-]+|[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+)$/

/** 入力されたユーザー名を API に渡せる形にする (先頭の @ を外す)。不正なら null */
export function normalizeActor(input: string): string | null {
  const value = input.trim().replace(/^@/, '')
  if (!value || value.length > 253 || !ACTOR.test(value)) return null
  return value.startsWith('did:') ? value : value.toLowerCase()
}

/** 入力された検索語を整える。空・長すぎる場合は null */
export function normalizeQuery(input: string): string | null {
  const value = input.trim()
  if (!value || value.length > DECK_MAX_QUERY) return null
  return value
}

export function newColumnId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/** 1 列分の設定を検証する。不正なら null (保存済みの値が壊れていても表示を崩さない) */
export function sanitizeColumn(raw: unknown): DeckColumn | null {
  if (!isRecord(raw)) return null
  const type = raw.type
  if (typeof type !== 'string' || !DECK_TYPES.includes(type as DeckColumnType)) return null
  const id = typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(raw.id) ? raw.id : newColumnId()
  const width: DeckWidth = DECK_WIDTHS.includes(raw.width as DeckWidth) ? (raw.width as DeckWidth) : 'medium'
  switch (type as DeckColumnType) {
    case 'timeline':
    case 'notifications':
    case 'likes':
    case 'bookmarks':
    case 'chat':
      return { id, type: type as DeckColumnType, width }
    case 'media': {
      // 元は Following (指定なし)・フィード / リスト・ユーザーのどれか 1 つ
      const uri = typeof raw.uri === 'string' && (FEED_URI.test(raw.uri) || LIST_URI.test(raw.uri)) ? raw.uri : undefined
      const actor = typeof raw.actor === 'string' ? normalizeActor(raw.actor) : null
      if ((raw.uri !== undefined && !uri) || (raw.actor !== undefined && !actor) || (uri && actor)) return null
      return { id, type: 'media', width, ...(uri ? { uri } : {}), ...(actor ? { actor } : {}) }
    }
    case 'feed':
      return typeof raw.uri === 'string' && FEED_URI.test(raw.uri) ? { id, type: 'feed', width, uri: raw.uri } : null
    case 'list':
      return typeof raw.uri === 'string' && LIST_URI.test(raw.uri) ? { id, type: 'list', width, uri: raw.uri } : null
    case 'author': {
      const actor = typeof raw.actor === 'string' ? normalizeActor(raw.actor) : null
      return actor ? { id, type: 'author', width, actor } : null
    }
    case 'search': {
      const query = typeof raw.query === 'string' ? normalizeQuery(raw.query) : null
      const sort: DeckSearchSort = raw.sort === 'top' ? 'top' : 'latest'
      return query ? { id, type: 'search', width, query, sort } : null
    }
  }
}

/** 列の一覧を検証する (不正な列・重複した ID は除き、上限までにする) */
export function sanitizeColumns(raw: unknown): DeckColumn[] {
  if (!Array.isArray(raw)) return []
  const ids = new Set<string>()
  const result: DeckColumn[] = []
  for (const item of raw) {
    const col = sanitizeColumn(item)
    if (!col) continue
    if (ids.has(col.id)) col.id = newColumnId()
    ids.add(col.id)
    result.push(col)
    if (result.length >= DECK_MAX_COLUMNS) break
  }
  return result
}

/** 初めて開いたときの列 (id は固定。2 つのタブで初めて開いても、同じ列とみなして 2 組にしないため) */
export function defaultColumns(): DeckColumn[] {
  return [
    { id: 'default-timeline', type: 'timeline', width: 'medium' },
    { id: 'default-notifications', type: 'notifications', width: 'medium' },
  ]
}

/** 列を左右に動かした新しい配列を返す (端なら同じ並び) */
export function moveColumn(columns: readonly DeckColumn[], id: string, delta: -1 | 1): DeckColumn[] {
  const list = [...columns]
  const from = list.findIndex((c) => c.id === id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= list.length) return list
  const [col] = list.splice(from, 1)
  list.splice(to, 0, col!)
  return list
}

/** 同じ内容の列 (幅と ID を除く) か */
export function sameColumn(a: DeckColumn, b: DeckColumn): boolean {
  return a.type === b.type && a.uri === b.uri && a.actor === b.actor && a.query === b.query && (a.sort ?? '') === (b.sort ?? '')
}

/** 画像だけの列の元 (ユーザー・リスト・フィード。指定がなければ Following) */
export function mediaSourceKind(col: DeckColumn): 'feed' | 'list' | 'author' | 'timeline' {
  if (col.actor) return 'author'
  if (col.uri && LIST_URI.test(col.uri)) return 'list'
  if (col.uri) return 'feed'
  return 'timeline'
}

/** 投稿の一覧の列 (通知・チャット以外) の取得関数を作る */
export function columnFetcher(agent: Agent, col: DeckColumn): (cursor?: string) => Promise<FeedPage<FeedViewPost>> {
  return async (cursor) => {
    const params = { cursor, limit: 30 }
    switch (col.type) {
      case 'likes': {
        // 自分のいいねだけが取得できる (他人のいいねは AppView が返さない)
        const { data } = await agent.app.bsky.feed.getActorLikes({ ...params, actor: agent.assertDid })
        return { items: data.feed, cursor: data.cursor }
      }
      case 'bookmarks': {
        const { data } = await agent.app.bsky.bookmark.getBookmarks(params)
        // 削除済み・ブロックされた投稿は出さない
        const items = data.bookmarks.flatMap((b) => (AppBskyFeedDefs.isPostView(b.item) ? [{ post: b.item }] : []))
        return { items, cursor: data.cursor }
      }
      case 'media': {
        const kind = mediaSourceKind(col)
        if (kind === 'author') {
          const { data } = await agent.getAuthorFeed({ ...params, actor: col.actor!, filter: 'posts_with_media' })
          return { items: data.feed, cursor: data.cursor }
        }
        return columnFetcher(agent, { ...col, type: kind })(cursor)
      }
      case 'timeline': {
        const { data } = await agent.getTimeline(params)
        return { items: data.feed, cursor: data.cursor }
      }
      case 'feed': {
        const { data } = await agent.app.bsky.feed.getFeed({ ...params, feed: col.uri! })
        return { items: data.feed, cursor: data.cursor }
      }
      case 'list': {
        const { data } = await agent.app.bsky.feed.getListFeed({ ...params, list: col.uri! })
        return { items: data.feed, cursor: data.cursor }
      }
      case 'author': {
        const { data } = await agent.getAuthorFeed({ ...params, actor: col.actor!, filter: 'posts_and_author_threads' })
        return { items: data.feed, cursor: data.cursor }
      }
      case 'search': {
        // 投稿検索はログインが必要 (公開 AppView は認証なしでは返さない)
        const { data } = await agent.app.bsky.feed.searchPosts({ ...params, q: col.query!, sort: col.sort ?? 'latest' })
        return { items: data.posts.map((post) => ({ post })), cursor: data.cursor }
      }
      default:
        return { items: [] }
    }
  }
}
