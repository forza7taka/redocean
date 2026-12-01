import { AtUri } from '@atproto/api'
import type { RouteLocationRaw } from 'vue-router'

/** at:// URI からレコードキーを取り出す (末尾 13 文字の切り出しは TID 以外で壊れるため使わない) */
export function rkeyOf(uri: string): string {
  return new AtUri(uri).rkey
}

/**
 * 公開のレコードの at:// URI を読む。スペース (権限付きのデータ) の at:space/... と、形の崩れた URI は null。
 * スペースの URI では host がスペースの DID になり、collection / rkey は別の作者のレコードを指すため、
 * 「自分のリポジトリのレコードか」の判定に使ってはいけない (@atproto/syntax 0.8.0 から受け付けるようになった)。
 */
export function parsePublicAtUri(uri: string | undefined): AtUri | null {
  if (!uri) return null
  try {
    const u = new AtUri(uri)
    return u.isSpace ? null : u
  } catch {
    return null
  }
}

/** bsky.app 上の URL (共有用)。スペースの URI など、公開のレコードでなければ bsky.app のトップ */
export function bskyAppUrl(uri: string, handle?: string): string {
  const u = parsePublicAtUri(uri)
  if (!u) return 'https://bsky.app/'
  const actor = handle || u.host
  if (u.collection === 'app.bsky.feed.post') {
    return `https://bsky.app/profile/${actor}/post/${u.rkey}`
  }
  if (u.collection === 'app.bsky.feed.generator') {
    return `https://bsky.app/profile/${actor}/feed/${u.rkey}`
  }
  if (u.collection === 'app.bsky.graph.starterpack') {
    return `https://bsky.app/starter-pack/${actor}/${u.rkey}`
  }
  if (u.collection === 'app.bsky.graph.list') {
    return `https://bsky.app/profile/${actor}/lists/${u.rkey}`
  }
  return `https://bsky.app/profile/${actor}`
}

/** http(s) の URL のみ許可する (javascript: 等のスキームによる XSS を防ぐ) */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

export function threadRoute(uri: string): RouteLocationRaw {
  return { name: 'thread', params: { uri } }
}

export function profileRoute(actor: string): RouteLocationRaw {
  return { name: 'profile', params: { handle: actor } }
}

/** ルートパラメータ / クエリを文字列として取り出す (配列なら先頭) */
export function paramString(value: unknown): string {
  if (Array.isArray(value)) return value.length ? String(value[0] ?? '') : ''
  return value == null ? '' : String(value)
}
