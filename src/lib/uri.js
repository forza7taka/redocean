import { AtUri } from '@atproto/api'

/** at:// URI からレコードキーを取り出す (末尾 13 文字の切り出しは TID 以外で壊れるため使わない) */
export function rkeyOf(uri) {
  return new AtUri(uri).rkey
}

/** bsky.app 上の URL (共有用) */
export function bskyAppUrl(uri, handle) {
  const u = new AtUri(uri)
  const actor = handle || u.host
  if (u.collection === 'app.bsky.feed.post') {
    return `https://bsky.app/profile/${actor}/post/${u.rkey}`
  }
  if (u.collection === 'app.bsky.feed.generator') {
    return `https://bsky.app/profile/${actor}/feed/${u.rkey}`
  }
  if (u.collection === 'app.bsky.graph.list') {
    return `https://bsky.app/profile/${actor}/lists/${u.rkey}`
  }
  return `https://bsky.app/profile/${actor}`
}

/** http(s) の URL のみ許可する (javascript: 等のスキームによる XSS を防ぐ) */
export function safeHttpUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

export function threadRoute(uri) {
  return { name: 'thread', params: { uri } }
}

export function profileRoute(actor) {
  return { name: 'profile', params: { handle: actor } }
}
