import type { Agent } from '@atproto/api'
import {
  CIRCLE_COLLECTIONS,
  CIRCLE_SPACE_TYPE,
  SpaceUnavailableError,
  deleteOwnSpaceRecord,
  listOwnSpaceRecords,
  putOwnSpaceRecord,
  spaceRef,
} from '@/lib/space'
import {
  abortable,
  createSharedSpace,
  isAccessRevoked,
  listSharedRecords,
  ownSpaceExists,
  parseSharedRef,
  withDeadline,
} from '@/lib/spaceShare'
import type { JoinedSpace, SharedSpaceRef } from '@/lib/spaceShare'
import { asObject, isRecordKey, newestFirst, readDate, readLangs, readText, textProblem } from '@/lib/spaceContent'
import { asError } from '@/types'

/**
 * 親しい友だちだけの投稿 (#220)。
 * - 自分の「親しい友だち」のスペースは 1 つ (skey 'friends')。持ち主 (作者) だけが書き、メンバーは読むだけ。
 * - レコードは circlePost に { text, createdAt, langs? }。テキストだけ (画像は対象外)。
 * - redocean 独自の形式なので、公式アプリには見えない。暗号化ではない。
 */

export const CIRCLE_SKEY = 'friends'

export function circleRefOf(did: string): SharedSpaceRef {
  return parseSharedRef(spaceRef(did, CIRCLE_SPACE_TYPE, CIRCLE_SKEY))!
}

export interface CirclePost {
  /** 作者 (スペースの持ち主) の DID */
  author: string
  rkey: string
  text: string
  createdAt: string
  langs?: string[]
}

/** 読んだ投稿を確かめる。形が違えば null (知らない項目は捨てる) */
export function parseCirclePost(author: string, rkey: unknown, value: unknown): CirclePost | null {
  const v = asObject(value)
  if (!v || !isRecordKey(rkey)) return null
  const text = readText(v.text)
  const createdAt = readDate(v.createdAt)
  if (text === null || createdAt === null) return null
  const langs = readLangs(v.langs)
  return { author, rkey, text, createdAt, ...(langs ? { langs } : {}) }
}

/** 書くレコード。本文が空・長すぎるときは投げる */
export function buildCirclePost(
  text: string,
  langs?: string[],
  now: Date = new Date(),
): { text: string; createdAt: string; langs?: string[] } {
  const problem = textProblem(text)
  if (problem) throw new Error(`Invalid text: ${problem}`)
  const l = readLangs(langs)
  return { text, createdAt: now.toISOString(), ...(l ? { langs: l } : {}) }
}

/** 自分の親しい友だちのスペースを用意する (なければ作る) */
export async function ensureOwnCircle(agent: Agent, did: string): Promise<SharedSpaceRef> {
  const ref = circleRefOf(did)
  if (await ownSpaceExists(agent, ref.ref)) return ref
  try {
    await createSharedSpace(agent, CIRCLE_SPACE_TYPE, CIRCLE_SKEY)
  } catch (e) {
    // 別の画面・端末が先に作った
    if (asError(e).error !== 'SpaceAlreadyExists') throw e
  }
  return ref
}

/**
 * 親しい友だちに投稿する。rkey は呼び出し側で 1 回の送信ごとに決める
 * (同じ rkey で送り直しても 1 件になる)
 */
export async function postToCircle(agent: Agent, did: string, rkey: string, text: string, langs?: string[]): Promise<CirclePost> {
  const record = buildCirclePost(text, langs)
  const ref = await ensureOwnCircle(agent, did)
  await putOwnSpaceRecord(agent, did, ref.ref, CIRCLE_COLLECTIONS.post, rkey, record)
  return { author: did, rkey, ...record }
}

export async function deleteCirclePost(agent: Agent, did: string, rkey: string): Promise<void> {
  await deleteOwnSpaceRecord(agent, did, circleRefOf(did).ref, CIRCLE_COLLECTIONS.post, rkey)
}

/** 一度に読む、参加した親しい友だちの数・表示する投稿の数の上限 */
export const MAX_JOINED_CIRCLES = 100
export const MAX_FEED_POSTS = 500

export interface CircleFeed {
  posts: CirclePost[]
  /** 読めなかった人の数 (通信の失敗など) */
  failed: number
  /** 外された・消された親しい友だち (参加の記録を消せる) */
  revoked: JoinedSpace[]
  /** 自分の親しい友だちのスペースがあるか */
  ownExists: boolean
}

/**
 * 自分の投稿と、参加した親しい友だちの投稿を新しい順に読む。
 * 全体に期限があり、過ぎたら読めた分だけ返す (残りは読めなかった人として数える)。
 * signal で打ち切られたら AbortError を投げる (画面を離れた・アカウントを切り替えた・読み直したとき。#226)
 */
export async function loadCircleFeed(agent: Agent, viewer: string, joined: JoinedSpace[], signal?: AbortSignal): Promise<CircleFeed> {
  const own = circleRefOf(viewer)
  const circles = joined.filter((j) => j.type === CIRCLE_SPACE_TYPE && j.authority !== viewer).slice(0, MAX_JOINED_CIRCLES)
  let failed = 0
  const revoked: JoinedSpace[] = []
  const deadline = withDeadline(signal)
  try {
    const ownExists = await abortable(ownSpaceExists(agent, own.ref), deadline.signal)
    const ownPosts = ownExists
      ? (await abortable(listOwnSpaceRecords(agent, viewer, own.ref, CIRCLE_COLLECTIONS.post, MAX_FEED_POSTS), deadline.signal)).map((r) =>
          parseCirclePost(viewer, r.rkey, r.value),
        )
      : []
    const others = await Promise.all(
      circles.map(async (j) => {
        const ref = parseSharedRef(j.ref)
        if (!ref) return []
        try {
          // 親しい友だちのスペースに書くのは持ち主だけ
          const rows = await listSharedRecords(agent, viewer, ref, ref.authority, CIRCLE_COLLECTIONS.post, deadline.signal)
          return rows.map((r) => parseCirclePost(ref.authority, r.rkey, r.value))
        } catch (e) {
          if (signal?.aborted) throw e
          if (e instanceof SpaceUnavailableError && e.reason === 'scope') throw e
          if (isAccessRevoked(e)) revoked.push(j)
          else failed++
          return []
        }
      }),
    )
    signal?.throwIfAborted()
    const posts = [...ownPosts, ...others.flat()].filter((p): p is CirclePost => p !== null)
    return { posts: newestFirst(posts).slice(0, MAX_FEED_POSTS), failed, revoked, ownExists }
  } finally {
    deadline.done()
  }
}
