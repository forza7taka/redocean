import { AtUri } from '@atproto/api'
import type { AppBskyGraphReferencelistoptout } from '@atproto/api'
import { useAgent } from '@/lib/agent'

/**
 * リスト / スターターパックの公開表示から自分を外してもらう (#121。app.bsky.graph.referencelistoptout)。
 * - 対象のリストの用途が参照用 (app.bsky.graph.defs#referencelist) のときだけ AppView が適用する
 * - AppView は相手とリストの組ごとに 1 件だけ扱い、重複は無視する
 * - 取り消すにはレコードを消す (listViewerState.referenceListOptOut にレコードの URI が入る)
 */

export const OPTOUT_COLLECTION = 'app.bsky.graph.referencelistoptout'
const LIST_COLLECTION = 'app.bsky.graph.list'
export const REFERENCE_LIST = 'app.bsky.graph.defs#referencelist'

export type OptOutRecord = AppBskyGraphReferencelistoptout.Record

/** DID 形式のリストの URI か (lexicon: 「Canonical, DID-based AT URI of the app.bsky.graph.list record」) */
export function isCanonicalListUri(uri: string | undefined): uri is string {
  if (!uri) return false
  try {
    const u = new AtUri(uri)
    return u.host.startsWith('did:') && u.collection === LIST_COLLECTION && Boolean(u.rkey)
  } catch {
    return false
  }
}

/** 外してもらうレコードを作る (リストの URI が DID 形式でなければ例外) */
export function buildOptOutRecord(listUri: string, createdAt: string): OptOutRecord {
  if (!isCanonicalListUri(listUri)) throw new Error(`Not a DID-based list URI: ${listUri}`)
  return { $type: OPTOUT_COLLECTION, subject: listUri, createdAt }
}

export interface OptOutState {
  /** 自分が作ったスターターパックか */
  isCreator: boolean
  /** 自分がメンバーに入っているか */
  isMember: boolean
  /** リストの用途 (list.purpose) */
  purpose: string | undefined
  /** すでに外してもらうレコードがあればその URI (list.viewer.referenceListOptOut) */
  optOutUri: string | undefined
}

/**
 * 画面で出す操作。
 * - optOut: 外してもらう (メンバーで、作成者ではなく、参照用リストのとき)
 * - undo: 取り消す (外してもらうレコードがあるとき。外れたあとはメンバーの一覧に出ないことがあるため、メンバーかどうかは問わない)
 */
export function optOutAction(s: OptOutState): 'optOut' | 'undo' | null {
  if (s.isCreator || s.purpose !== REFERENCE_LIST) return null
  if (s.optOutUri) return 'undo'
  return s.isMember ? 'optOut' : null
}

/** 自分のリポジトリの referencelistoptout のレコードの rkey (それ以外は null) */
export function optOutRkeyOf(uri: string | undefined, myDid: string): string | null {
  if (!uri) return null
  try {
    const u = new AtUri(uri)
    return u.host === myDid && u.collection === OPTOUT_COLLECTION && u.rkey ? u.rkey : null
  } catch {
    return null
  }
}

/** 外してもらうレコードを作り、その URI を返す */
export async function optOutOfList(myDid: string, listUri: string): Promise<string> {
  const record = buildOptOutRecord(listUri, new Date().toISOString())
  const { data } = await useAgent().com.atproto.repo.createRecord({ repo: myDid, collection: OPTOUT_COLLECTION, record })
  return data.uri
}

/** 外してもらうレコードを消す (取り消し) */
export async function undoOptOut(myDid: string, uri: string): Promise<void> {
  const rkey = optOutRkeyOf(uri, myDid)
  if (!rkey) throw new Error(`Not your opt-out record: ${uri}`)
  await useAgent().com.atproto.repo.deleteRecord({ repo: myDid, collection: OPTOUT_COLLECTION, rkey })
}
