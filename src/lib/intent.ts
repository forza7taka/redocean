import { normalizeActor } from '@/lib/searchQuery'
import { paramString } from '@/lib/uri'

/**
 * 外部のサイトから redocean を開くリンク (bsky.app の /intent/compose に合わせた形)。
 * - /intent/follow?handle=alice.bsky.social … プロフィールを表示して、フォローするか確認する
 * - /intent/compose?text=… … 本文を入れた状態で投稿画面を開く (送信は利用者が行う)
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
