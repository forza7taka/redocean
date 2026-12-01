/**
 * 複数アカウントの操作で使う判定 (#106 投稿するアカウントを選ぶ・#177 別のアカウントでいいね・#103 通知をまとめて見る)。
 * 画面に依存しない純粋な関数だけを置く。
 */
import { isSignedIn } from '@/types'
import type { Account, PostView } from '@/types'

/** ログイン中のアカウント (一覧の順) */
export function signedInAccounts<A extends Pick<Account, 'did' | 'session' | 'oauth'>>(accounts: readonly A[]): A[] {
  return accounts.filter((a) => isSignedIn(a))
}

/** 表示中のアカウント以外の、ログイン中のアカウント */
export function otherSignedInAccounts<A extends Pick<Account, 'did' | 'session' | 'oauth'>>(
  accounts: readonly A[],
  activeDid: string | null,
): A[] {
  return signedInAccounts(accounts).filter((a) => a.did !== activeDid)
}

/** 入口を出すか (ログイン中のアカウントが 2 つ以上) */
export function hasMultipleAccounts(accounts: readonly Pick<Account, 'did' | 'session' | 'oauth'>[]): boolean {
  return signedInAccounts(accounts).length >= 2
}

/**
 * アカウントを替えたときの既定値の入れ替え。
 * いまの値が前のアカウントの既定値のままなら新しいアカウントの既定値にし、利用者が変えていたらそのまま残す。
 */
export function replaceIfDefault<T>(current: T, previousDefault: T, nextDefault: T): T {
  return JSON.stringify(current) === JSON.stringify(previousDefault) ? nextDefault : current
}

export type TargetProblem = 'notFound' | 'replyDisabled' | 'quoteDisabled'

/**
 * 返信・引用先の投稿を、投稿するアカウントで取り直した結果の判定。
 * 見えない (ブロック・削除など)、返信の制限 (threadgate)、引用の制限 (postgate) のときは投稿させない。
 */
export function targetProblem(post: Pick<PostView, 'viewer'> | null | undefined, mode: 'reply' | 'quote'): TargetProblem | null {
  if (!post) return 'notFound'
  if (mode === 'reply' && post.viewer?.replyDisabled) return 'replyDisabled'
  if (mode === 'quote' && post.viewer?.embeddingDisabled) return 'quoteDisabled'
  return null
}
