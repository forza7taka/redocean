import type { Agent } from '@atproto/api'
import { GROUP_COLLECTIONS, GROUP_SPACE_TYPE, deleteOwnSpaceRecord, putOwnSpaceRecord, spaceCall } from '@/lib/space'
import { createSharedSpace, deleteSharedSpace, listAllSharedRecords, listSharedRecords, parseSharedRef } from '@/lib/spaceShare'
import type { SharedSpaceRef } from '@/lib/spaceShare'
import {
  asObject,
  graphemeCount,
  isDid,
  isRecordKey,
  newestFirst,
  readDate,
  readOptionalText,
  readText,
  textProblem,
  utf8Length,
} from '@/lib/spaceContent'
import { asError } from '@/types'

/**
 * 共同で作るリスト・招待制の掲示板 (#221)。
 * - グループはメンバー制のスペース。名前・説明・種類は groupInfo (rkey 'self'、持ち主だけが書く)。
 * - 掲示板: メンバーがそれぞれ自分の PDS の groupNote に { text, createdAt } を書く。
 * - 共同のリスト: メンバーがそれぞれ groupListItem に { subject, note?, createdAt } を足す。
 */

export type GroupKind = 'list' | 'board'
export const GROUP_KINDS: readonly GroupKind[] = ['list', 'board']

export const MAX_GROUP_NAME_GRAPHEMES = 64
export const MAX_GROUP_NAME_BYTES = 640
export const MAX_GROUP_DESCRIPTION_GRAPHEMES = 300
export const MAX_GROUP_DESCRIPTION_BYTES = 3000
export const MAX_LIST_NOTE_GRAPHEMES = 100
export const MAX_LIST_NOTE_BYTES = 1000
export const GROUP_INFO_RKEY = 'self'

export interface GroupInfo {
  name: string
  description?: string
  kind: GroupKind
}

export type GroupInfoProblem = 'nameEmpty' | 'nameTooLong' | 'descriptionTooLong'

export function groupInfoProblem(info: { name: string; description?: string }): GroupInfoProblem | null {
  const name = textProblem(info.name, MAX_GROUP_NAME_GRAPHEMES, MAX_GROUP_NAME_BYTES)
  if (name === 'empty') return 'nameEmpty'
  if (name === 'tooLong') return 'nameTooLong'
  if (info.description && textProblem(info.description, MAX_GROUP_DESCRIPTION_GRAPHEMES, MAX_GROUP_DESCRIPTION_BYTES) === 'tooLong') {
    return 'descriptionTooLong'
  }
  return null
}

/** 読んだ groupInfo を確かめる (形が違えば null。知らない項目は捨てる) */
export function parseGroupInfo(value: unknown): GroupInfo | null {
  const v = asObject(value)
  if (!v) return null
  const name = readText(v.name, MAX_GROUP_NAME_GRAPHEMES, MAX_GROUP_NAME_BYTES)
  const description = readOptionalText(v.description, MAX_GROUP_DESCRIPTION_GRAPHEMES, MAX_GROUP_DESCRIPTION_BYTES)
  if (name === null || description === null) return null
  if (typeof v.kind !== 'string' || !(GROUP_KINDS as readonly string[]).includes(v.kind)) return null
  return { name, kind: v.kind as GroupKind, ...(description ? { description } : {}) }
}

/**
 * グループを作る。skey は呼び出し側で 1 回の作成ごとに決める
 * (通信の失敗のあとに送り直しても、グループが 2 つにならない)
 */
/** グループを作る途中で失敗し、作ったスペースを片付けた (次の作成は新しい skey で) */
export class GroupCleanedUpError extends Error {
  constructor(cause: unknown) {
    super(asError(cause).message ?? 'Failed to create group', { cause })
    this.name = 'GroupCleanedUpError'
  }
}

export async function createGroup(agent: Agent, did: string, skey: string, info: GroupInfo): Promise<SharedSpaceRef> {
  const problem = groupInfoProblem(info)
  if (problem) throw new Error(`Invalid group: ${problem}`)
  let ref: SharedSpaceRef
  try {
    ref = await createSharedSpace(agent, GROUP_SPACE_TYPE, skey)
  } catch (e) {
    if (asError(e).error !== 'SpaceAlreadyExists') throw e
    ref = parseSharedRef(`at:space/${did}/${GROUP_SPACE_TYPE}/${skey}`)!
  }
  try {
    await putOwnSpaceRecord(agent, did, ref.ref, GROUP_COLLECTIONS.info, GROUP_INFO_RKEY, {
      name: info.name,
      kind: info.kind,
      ...(info.description?.trim() ? { description: info.description } : {}),
      createdAt: new Date().toISOString(),
    })
  } catch (e) {
    // 名前のないグループを残さない (いじわるテストの指摘)。片付けにも失敗したら、一覧の画面から削除できる
    const cleaned = await deleteSharedSpace(agent, ref.ref).then(
      () => true,
      () => false,
    )
    // 片付けたスペースの skey では作り直せない PDS があるかもしれないので、次は新しい skey で作らせる
    throw cleaned ? new GroupCleanedUpError(e) : e
  }
  return ref
}

/** グループの名前・説明・種類を読む (持ち主の分) */
export async function loadGroupInfo(agent: Agent, viewer: string, ref: SharedSpaceRef, signal?: AbortSignal): Promise<GroupInfo | null> {
  const rows = await listSharedRecords(agent, viewer, ref, ref.authority, GROUP_COLLECTIONS.info, signal)
  const row = rows.find((r) => r.rkey === GROUP_INFO_RKEY)
  return row ? parseGroupInfo(row.value) : null
}

export const MAX_OWN_GROUPS = 200

/** 自分が持ち主のグループ */
export async function listOwnGroups(agent: Agent, did: string): Promise<SharedSpaceRef[]> {
  return spaceCall(async () => {
    const out: SharedSpaceRef[] = []
    let cursor: string | undefined
    do {
      const { data } = await agent.com.atproto.space.listSpaces({ spaceDid: did, spaceType: GROUP_SPACE_TYPE, limit: 100, cursor })
      for (const s of data.spaces) {
        const ref = parseSharedRef(s.space)
        if (ref && ref.authority === did && ref.type === GROUP_SPACE_TYPE) out.push(ref)
      }
      cursor = data.spaces.length ? data.cursor : undefined
    } while (cursor && out.length < MAX_OWN_GROUPS)
    return out.slice(0, MAX_OWN_GROUPS)
  })
}

// ---- 掲示板 ----

export interface GroupNote {
  author: string
  rkey: string
  text: string
  createdAt: string
}

export function parseGroupNote(author: string, rkey: unknown, value: unknown): GroupNote | null {
  const v = asObject(value)
  if (!v || !isDid(author) || !isRecordKey(rkey)) return null
  const text = readText(v.text)
  const createdAt = readDate(v.createdAt)
  if (text === null || createdAt === null) return null
  return { author, rkey, text, createdAt }
}

export const MAX_BOARD_NOTES = 1000

/** truncated: 書いた人が多すぎて、一部の人の分を読んでいない (画面に出す) */
export async function loadBoard(
  agent: Agent,
  viewer: string,
  ref: SharedSpaceRef,
  signal?: AbortSignal,
): Promise<{ notes: GroupNote[]; failed: number; truncated: boolean }> {
  const { records, failed, truncated } = await listAllSharedRecords(agent, viewer, ref, GROUP_COLLECTIONS.note, signal)
  const notes = records.map((r) => parseGroupNote(r.repo, r.rkey, r.value)).filter((n): n is GroupNote => n !== null)
  return { notes: newestFirst(notes).slice(0, MAX_BOARD_NOTES), failed, truncated }
}

/** 掲示板に書く。rkey は 1 回の送信ごとに呼び出し側で決める */
export async function writeNote(agent: Agent, did: string, ref: SharedSpaceRef, rkey: string, text: string): Promise<GroupNote> {
  const problem = textProblem(text)
  if (problem) throw new Error(`Invalid text: ${problem}`)
  const record = { text, createdAt: new Date().toISOString() }
  await putOwnSpaceRecord(agent, did, ref.ref, GROUP_COLLECTIONS.note, rkey, record)
  return { author: did, rkey, ...record }
}

export async function deleteNote(agent: Agent, did: string, ref: SharedSpaceRef, rkey: string): Promise<void> {
  await deleteOwnSpaceRecord(agent, did, ref.ref, GROUP_COLLECTIONS.note, rkey)
}

// ---- 共同のリスト ----

export interface GroupListItem {
  /** 足した人 */
  author: string
  rkey: string
  /** リストに入れたアカウントの DID */
  subject: string
  note?: string
  createdAt: string
}

export function parseGroupListItem(author: string, rkey: unknown, value: unknown): GroupListItem | null {
  const v = asObject(value)
  if (!v || !isDid(author) || !isRecordKey(rkey) || !isDid(v.subject)) return null
  const createdAt = readDate(v.createdAt)
  const note = readOptionalText(v.note, MAX_LIST_NOTE_GRAPHEMES, MAX_LIST_NOTE_BYTES)
  if (createdAt === null || note === null) return null
  return { author, rkey, subject: v.subject, createdAt, ...(note ? { note } : {}) }
}

export interface MergedListEntry {
  subject: string
  /** 足した人 (重複なし、先に足した順) */
  addedBy: string[]
  /** 足した人ごとのメモ */
  notes: { author: string; note: string }[]
  /** いちばん新しく足された日時 */
  latestAt: string
  /** 自分が足したレコードの rkey (外すときに使う) */
  myRkeys: string[]
}

export const MAX_LIST_ENTRIES = 1000

/** 全員の分をまとめ、同じアカウントは 1 つにする (新しく足された順) */
export function mergeListItems(items: GroupListItem[], viewer: string): MergedListEntry[] {
  const bySubject = new Map<string, MergedListEntry>()
  const sorted = [...items].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  for (const item of sorted) {
    let entry = bySubject.get(item.subject)
    if (!entry) {
      entry = { subject: item.subject, addedBy: [], notes: [], latestAt: item.createdAt, myRkeys: [] }
      bySubject.set(item.subject, entry)
    }
    if (!entry.addedBy.includes(item.author)) entry.addedBy.push(item.author)
    if (item.note && !entry.notes.some((n) => n.author === item.author && n.note === item.note)) {
      entry.notes.push({ author: item.author, note: item.note })
    }
    if (Date.parse(item.createdAt) > Date.parse(entry.latestAt)) entry.latestAt = item.createdAt
    if (item.author === viewer) entry.myRkeys.push(item.rkey)
  }
  return [...bySubject.values()].sort((a, b) => Date.parse(b.latestAt) - Date.parse(a.latestAt)).slice(0, MAX_LIST_ENTRIES)
}

/** リストのレコードの rkey。同じ人を二度足しても 1 件になるよう、DID が使えればそれを使う */
export function listItemRkey(subject: string, fallback: () => string): string {
  return isRecordKey(subject) ? subject : fallback()
}

/** 一度に扱うリストの項目 (まとめる前) の上限 */
export const MAX_LIST_ITEMS = 5000

/** 全員の分の項目 (まとめる前。足す・外すときに使う) と、まとめた一覧 */
export async function loadList(
  agent: Agent,
  viewer: string,
  ref: SharedSpaceRef,
  signal?: AbortSignal,
): Promise<{ items: GroupListItem[]; entries: MergedListEntry[]; failed: number; truncated: boolean }> {
  const { records, failed, truncated } = await listAllSharedRecords(agent, viewer, ref, GROUP_COLLECTIONS.listItem, signal)
  const items = records
    .map((r) => parseGroupListItem(r.repo, r.rkey, r.value))
    .filter((i): i is GroupListItem => i !== null)
    .slice(0, MAX_LIST_ITEMS)
  return { items, entries: mergeListItems(items, viewer), failed, truncated }
}

export async function addListItem(
  agent: Agent,
  did: string,
  ref: SharedSpaceRef,
  rkey: string,
  subject: string,
  note?: string,
): Promise<GroupListItem> {
  if (!isDid(subject)) throw new Error('Invalid subject')
  const n = note?.trim() ? note : undefined
  if (n && listNoteTooLong(n)) throw new Error('Invalid note: tooLong')
  const record = { subject, createdAt: new Date().toISOString(), ...(n ? { note: n } : {}) }
  await putOwnSpaceRecord(agent, did, ref.ref, GROUP_COLLECTIONS.listItem, rkey, record)
  return { author: did, rkey, ...record }
}

/** リストのメモが長すぎるか (書記素とバイトで数える。画面の判定と取り込みの判定をそろえる。#226) */
export function listNoteTooLong(note: string): boolean {
  return graphemeCount(note) > MAX_LIST_NOTE_GRAPHEMES || utf8Length(note) > MAX_LIST_NOTE_BYTES
}

export async function removeListItem(agent: Agent, did: string, ref: SharedSpaceRef, rkey: string): Promise<void> {
  await deleteOwnSpaceRecord(agent, did, ref.ref, GROUP_COLLECTIONS.listItem, rkey)
}
