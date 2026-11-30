/**
 * フィードに新着を読み直してほしいときの合図 (#212)。
 * 自分が投稿したあと、タイムラインに戻ったときにすぐ読み直すために使う。
 */
let lastPostedAt = 0

/** 自分が投稿した (投稿画面から呼ぶ) */
export function notifyPosted(now = Date.now()) {
  lastPostedAt = now
}

/** 最後に投稿した時刻 (ミリ秒) */
export function lastPosted(): number {
  return lastPostedAt
}

/** 前の更新から、戻ったときに読み直すまでの間隔 (これより短いときは読み直さない) */
export const RESUME_REFRESH_AFTER = 10_000

/** AppView に投稿が反映されるまでの待ち時間 (自分の投稿のあと、もう一度読み直す) */
export const POSTED_RETRY_DELAY = 2_500

/**
 * 戻ったとき (画面の再表示・タブやアプリが前に出たとき) に読み直すか。
 * 前の更新から一定時間たった、または前の更新のあとに自分が投稿した場合。
 */
export function shouldRefreshOnResume(lastRefreshAt: number, now: number, postedAt: number = lastPostedAt): boolean {
  return now - lastRefreshAt >= RESUME_REFRESH_AFTER || postedAt > lastRefreshAt
}
