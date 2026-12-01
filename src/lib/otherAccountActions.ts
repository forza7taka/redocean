/**
 * 別のアカウントでいいね・リポストする (#177)。表示中のアカウントは切り替えない。
 * Agent は呼び出し側が agentFor(did) で得て渡す (画面に依存せずテストできるように)。
 */
import { AtUri } from '@atproto/api'
import type { Agent } from '@atproto/api'
import type { PostView } from '@/types'

export type OtherAction = 'like' | 'repost'

/** そのアカウントから見た投稿の状態 */
export interface AccountPostState {
  /** そのアカウントで投稿が見えるか (ブロック・削除などで見えないと false) */
  found: boolean
  /** そのアカウントの like レコードの URI */
  like?: string
  /** そのアカウントの repost レコードの URI */
  repost?: string
}

/** そのアカウントで投稿を取り直し、いいね・リポスト済みかを得る */
export async function loadPostState(agent: Agent, uri: string): Promise<AccountPostState> {
  const { data } = await agent.getPosts({ uris: [uri] })
  const post = data.posts.find((p) => p.uri === uri)
  if (!post) return { found: false }
  return { found: true, like: post.viewer?.like, repost: post.viewer?.repost }
}

/** レコードがそのアカウントのものか (別のアカウントのレコードを消そうとしない) */
export function isOwnRecord(uri: string, did: string): boolean {
  try {
    return new AtUri(uri).host === did
  } catch {
    return false
  }
}

/** いいね・リポストを切り替え、新しい状態を返す */
export async function toggleAs(
  agent: Agent,
  post: Pick<PostView, 'uri' | 'cid'>,
  state: AccountPostState,
  action: OtherAction,
): Promise<AccountPostState> {
  const did = agent.assertDid
  const current = state[action]
  if (current) {
    if (!isOwnRecord(current, did)) throw new Error('Record does not belong to the account')
    if (action === 'like') await agent.deleteLike(current)
    else await agent.deleteRepost(current)
    return { ...state, [action]: undefined }
  }
  const res = action === 'like' ? await agent.like(post.uri, post.cid) : await agent.repost(post.uri, post.cid)
  return { ...state, [action]: res.uri }
}

/** 表示中の投稿の数を増減する (表示中のアカウントの状態 viewer は変えない) */
export function adjustCount(post: Pick<PostView, 'likeCount' | 'repostCount'>, action: OtherAction, delta: 1 | -1): void {
  if (action === 'like') post.likeCount = Math.max(0, (post.likeCount ?? 0) + delta)
  else post.repostCount = Math.max(0, (post.repostCount ?? 0) + delta)
}

/** 同じアカウント・同じ操作の二重実行を防ぐ (処理中なら何もせず undefined) */
export function createActionGuard() {
  const running = new Set<string>()
  return {
    has: (key: string) => running.has(key),
    async run<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
      if (running.has(key)) return undefined
      running.add(key)
      try {
        return await fn()
      } finally {
        running.delete(key)
      }
    },
  }
}

/** 操作した結果を覚えておく時間。AppView に反映されるまで、取り直した値より操作した結果を使う */
export const RECENT_ACTION_TTL = 2 * 60_000

/**
 * 別のアカウントで操作した結果 (アカウントと投稿ごと)。
 * ダイアログを開き直したときに、AppView の反映待ちで「まだいいねしていない」と取り直して二重に作らないようにする。
 * ページを開いている間だけ覚える (保存しない)
 */
export function createRecentStates(ttl = RECENT_ACTION_TTL, now: () => number = Date.now) {
  const map = new Map<string, { state: AccountPostState; at: number }>()
  const key = (did: string, uri: string) => `${did} ${uri}`
  return {
    remember(did: string, uri: string, state: AccountPostState) {
      map.set(key(did, uri), { state: { ...state }, at: now() })
    },
    /** 覚えている結果があればそれを、なければ取り直した値を使う */
    prefer(did: string, uri: string, fetched: AccountPostState): AccountPostState {
      const entry = map.get(key(did, uri))
      if (!entry) return fetched
      if (now() - entry.at > ttl) {
        map.delete(key(did, uri))
        return fetched
      }
      // 投稿が見えなくなった (ブロック・削除) ときは取り直した値を使う
      if (!fetched.found) return fetched
      return { ...fetched, like: entry.state.like, repost: entry.state.repost }
    },
  }
}

/** ページ全体で 1 つ (どの投稿のダイアログからでも同じ結果を使う) */
export const recentStates = createRecentStates()
