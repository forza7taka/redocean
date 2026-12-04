import { normalizeActor } from '@/lib/searchQuery'
import { paramString, parsePublicAtUri } from '@/lib/uri'
import type { PostView } from '@/types'

/**
 * 外部のサイトから redocean を開くリンク (bsky.app の /intent/compose に合わせた形)。
 * - /intent/follow?handle=alice.bsky.social … プロフィールを表示して、フォローするか確認する
 * - /intent/compose?text=… … 本文を入れた状態で投稿画面を開く (送信は利用者が行う)
 * - /intent/compose?at-uri=at://… … その投稿を引用した状態で投稿画面を開く (#237。公式アプリの PR #12399 に合わせる)
 */

/** 投稿画面に入れる本文の長さの上限 (文字数)。投稿の上限 (300 書記素) を超えた分は投稿画面で警告する */
export const INTENT_TEXT_MAX_LENGTH = 3000

/** /intent/follow のクエリからフォローする相手 (ハンドル / DID) を取り出す。正しくなければ null */
export function followIntentActor(query: Record<string, unknown>): string | null {
  const value = paramString(query.handle ?? query.did ?? query.actor)
  if (!value || value.length > 2048) return null
  return normalizeActor(value)
}

/** /intent/compose のクエリから本文を取り出す (制御文字を除き、長さを制限する) */
export function composeIntentText(query: Record<string, unknown>): string {
  const value = paramString(query.text)
  // 改行とタブ以外の制御文字は除く
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
  return Array.from(cleaned).slice(0, INTENT_TEXT_MAX_LENGTH).join('')
}

/** at-uri の長さの上限 (これより長いものは受け付けない) */
const INTENT_AT_URI_MAX_LENGTH = 1024

/** 投稿の at-uri (作者は DID。DID とレコードキーの文字は atproto の仕様の範囲)。クエリ・フラグメントは付けられない */
const POST_AT_URI = /^at:\/\/(did:[a-z]+:[a-zA-Z0-9._:%-]*[a-zA-Z0-9._-])\/app\.bsky\.feed\.post\/([a-zA-Z0-9._:~-]{1,512})$/

/**
 * /intent/compose のクエリから、引用する投稿の at-uri を取り出す (#237)。
 * 投稿 (app.bsky.feed.post) の公開の at-uri で、作者が DID のものだけを受け付ける。それ以外は null (無視する)。
 */
export function composeIntentQuoteUri(query: Record<string, unknown>): string | null {
  const value = paramString(query['at-uri']).trim()
  if (!value || value.length > INTENT_AT_URI_MAX_LENGTH) return null
  // AtUri は緩く読む (../ なども通す) ため、DID とレコードキーの構文 (atproto の仕様) を先に厳しく確かめる
  const m = POST_AT_URI.exec(value)
  if (!m || m[2] === '.' || m[2] === '..') return null
  const u = parsePublicAtUri(value)
  if (!u || u.host !== m[1] || u.collection !== 'app.bsky.feed.post' || u.rkey !== m[2]) return null
  return value
}

/** 引用できない理由 (#237)。null なら引用できる */
export type IntentQuoteProblem = 'notFound' | 'quoteDisabled' | 'blocked'

/** リンクで渡された投稿を引用できるか確かめる (引用ボタンを通らないため、ここで確かめる) */
export function intentQuoteProblem(post: Pick<PostView, 'author' | 'viewer'> | null | undefined): IntentQuoteProblem | null {
  if (!post) return 'notFound'
  if (post.author.viewer?.blocking || post.author.viewer?.blockedBy) return 'blocked'
  if (post.viewer?.embeddingDisabled) return 'quoteDisabled'
  return null
}
