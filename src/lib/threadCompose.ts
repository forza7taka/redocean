/** スレッドを続けて書いて一度に投稿する (#127) */

/** 投稿の参照 (com.atproto.repo.strongRef) */
export interface StrongRef {
  uri: string
  cid: string
}

/** 次に投稿する返信の位置 (app.bsky.feed.post#replyRef) */
export interface ThreadPosition {
  root: StrongRef
  parent: StrongRef
}

/** 1 件目に続けて書ける投稿の数 (1 件目と合わせて 10 件まで) */
export const MAX_FOLLOW_UPS = 9

/** 続きの本文のうち、空でないものを順に取り出す */
export function followUpTexts(items: { text: string }[]): string[] {
  return items.map((i) => i.text.trim()).filter((t) => t.length > 0)
}

export interface FollowUpResult {
  /** 投稿できた続き */
  posted: StrongRef[]
  /** 失敗した続きの位置 (texts の添字)。すべて投稿できたら null */
  failedAt: number | null
  error?: unknown
  /** 次に投稿するときの返信の位置 (失敗したときの続きに使う) */
  position: ThreadPosition
}

/**
 * 続きを 1 件ずつ、前の投稿への返信として投稿する。root はスレッドの起点のまま変えない。
 * 途中で失敗したら止めて、投稿できた分と、続きから投稿するための位置を返す (二重投稿を防ぐため、やり直しはしない)。
 */
export async function postFollowUps(
  texts: string[],
  start: ThreadPosition,
  post: (text: string, reply: ThreadPosition) => Promise<StrongRef>,
): Promise<FollowUpResult> {
  const posted: StrongRef[] = []
  let position: ThreadPosition = { root: start.root, parent: start.parent }
  for (let i = 0; i < texts.length; i++) {
    try {
      const ref = await post(texts[i]!, position)
      posted.push(ref)
      position = { root: position.root, parent: ref }
    } catch (error) {
      return { posted, failedAt: i, error, position }
    }
  }
  return { posted, failedAt: null, position }
}
