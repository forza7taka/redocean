import { reactive } from 'vue'
import type { Agent } from '@atproto/api'
import {
  PERSONAL_COLLECTIONS,
  SpaceUnavailableError,
  deleteOwnSpaceRecord,
  ensurePersonalSpace,
  getOwnSpaceRecord,
  listOwnSpaceRecords,
  personalSpaceRef,
  putOwnSpaceRecord,
} from '@/lib/space'
import { cutGraphemes, graphemeCount } from '@/lib/spaceContent'
import { onLogout } from '@/lib/logoutHooks'

/**
 * 非公開のブックマークのフォルダとメモ (#219。features.privateBookmarks)。
 *
 * - 公式のブックマーク (app.bsky.bookmark) はそのまま使い、付加情報だけを自分だけのスペースに置く。
 *   - フォルダ: org.forza7.redocean.bookmarkFolder { name, createdAt }。rkey はランダム。
 *   - 付加情報: org.forza7.redocean.bookmark { subject, folder?, note?, createdAt, updatedAt }。
 *     rkey は投稿の URI の SHA-256 を base32 にしたもの (同じ投稿で 1 件。別の投稿に付かない)。
 * - データは本人の PDS (スペース) だけに置く。ブラウザ (localStorage など) には保存せず、画面を開いている間だけメモリに持つ。
 * - 読み込みと書き込みはアカウントごとに 1 本の列で順に行う (二重押し・遅い応答で、古い値が新しい値を上書きしないように)。
 * - 取り込むときは型と上限を確かめる。不正なものは捨て、長すぎる名前・メモは切る (他の端末から来たデータでも信用しない)。
 * - 公式のブックマークに無い付加情報 (他の端末・公式アプリで外したもの) は、一覧が公式のブックマークから作られるので表示されない。
 */

export const BOOKMARK_COLLECTION = PERSONAL_COLLECTIONS.bookmark
export const BOOKMARK_FOLDER_COLLECTION = PERSONAL_COLLECTIONS.bookmarkFolder

/** フォルダ名の上限 (見た目の文字数 = 書記素で数える。#226 でコードポイントからそろえた) */
export const MAX_FOLDER_NAME = 50
/** メモの上限 (書記素で数える。#226) */
export const MAX_BOOKMARK_NOTE = 1000
/** フォルダの数の上限 */
export const MAX_FOLDERS = 100
/** 読み込む付加情報の上限 */
export const MAX_BOOKMARK_INFOS = 5000

export interface BookmarkFolder {
  rkey: string
  name: string
  createdAt: string
}

export interface BookmarkInfo {
  subject: string
  folder?: string
  note?: string
  createdAt: string
  updatedAt: string
}

/** 絞り込み: すべて / フォルダなし / フォルダの rkey */
export type FolderFilter = 'all' | 'none' | string

// ---- 検証 ----

const RECORD_KEY = /^[a-zA-Z0-9._:~-]{1,512}$/
const POST_URI = /^at:\/\/did:[a-z]+:[a-zA-Z0-9._:%-]+\/app\.bsky\.feed\.post\/[a-zA-Z0-9._:~-]{1,512}$/

export function isRecordKey(value: unknown): value is string {
  return typeof value === 'string' && RECORD_KEY.test(value) && value !== '.' && value !== '..'
}

export function isPostUri(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 8192 && POST_URI.test(value)
}

/**
 * 前後の空白を除き、長すぎる分を書記素で切る (絵文字の途中で切らない)。
 * 結合文字を大量に重ねたもの (1 書記素が巨大) に備えて、先にコードポイントでも大きめに切る
 * (以前のコードポイントの上限より必ず多く残すので、既存のデータは削られない)
 */
const cut = (text: string, max: number) => cutGraphemes([...text.trim()].slice(0, max * 10).join(''), max).trim()

const folderNameSpaces = (text: string) => text.replace(/[\r\n\t]+/g, ' ')

/** 前後の空白を除き、長すぎる分を切る (改行・タブは空白にする) */
export function normalizeFolderName(text: string): string {
  return cut(folderNameSpaces(text), MAX_FOLDER_NAME)
}

/** 前後の空白を除き、長すぎる分を切る (改行は残す) */
export function normalizeBookmarkNote(text: string): string {
  return cut(text, MAX_BOOKMARK_NOTE)
}

/** 画面のカウンターと判定に使う長さ (保存するときと同じ数え方) */
export const folderNameLength = (text: string) => graphemeCount(folderNameSpaces(text).trim())
export const bookmarkNoteLength = (text: string) => graphemeCount(text.trim())

function isoOr(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || value.length > 64) return fallback
  return Number.isNaN(Date.parse(value)) ? fallback : value
}

/** スペースのフォルダのレコードを確かめる (不正なら null) */
export function parseFolder(rkey: unknown, value: unknown): BookmarkFolder | null {
  // all / none は絞り込みの値と重なるので使わない
  if (!isRecordKey(rkey) || rkey === 'all' || rkey === 'none' || !value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (typeof v.name !== 'string') return null
  const name = normalizeFolderName(v.name)
  if (!name) return null
  return { rkey, name, createdAt: isoOr(v.createdAt, new Date(0).toISOString()) }
}

/**
 * スペースの付加情報のレコードを確かめる (不正なら null)。
 * expectedRkey には subject から求めた rkey を渡す (違えば、別の投稿の情報なので捨てる)。
 */
export function parseBookmarkInfo(rkey: unknown, value: unknown, expectedRkey: string, folders: ReadonlySet<string>): BookmarkInfo | null {
  if (!isRecordKey(rkey) || rkey !== expectedRkey || !value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (!isPostUri(v.subject)) return null
  const epoch = new Date(0).toISOString()
  const createdAt = isoOr(v.createdAt, epoch)
  const info: BookmarkInfo = { subject: v.subject, createdAt, updatedAt: isoOr(v.updatedAt, createdAt) }
  // 無くなったフォルダ (削除の途中で失敗したもの) は「フォルダなし」として扱う
  if (isRecordKey(v.folder) && folders.has(v.folder)) info.folder = v.folder
  if (typeof v.note === 'string') {
    const note = normalizeBookmarkNote(v.note)
    if (note) info.note = note
  }
  return info
}

// ---- rkey ----

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567'

function base32(bytes: Uint8Array): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff
    bits += 8
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  return out
}

/** 投稿の URI から付加情報の rkey を決める (SHA-256 を base32 にした先頭 32 文字。spaceShare の joinedRkey と同じ方式) */
export async function bookmarkInfoRkey(subject: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(subject)))
  return base32(digest).slice(0, 32)
}

/** 新しいフォルダの rkey (ランダム 16 文字) */
export function newFolderRkey(): string {
  return base32(crypto.getRandomValues(new Uint8Array(10)))
}

// ---- 状態 (メモリだけ) ----

export interface PrivateBookmarkState {
  loaded: boolean
  loading: boolean
  /** 直前の読み込み・書き込みのエラー (SpaceUnavailableError なら理由を出す) */
  error: unknown
  folders: BookmarkFolder[]
  /** 投稿の URI → 付加情報 */
  infos: Record<string, BookmarkInfo>
}

const states = reactive<Record<string, PrivateBookmarkState>>({})
const queues = new Map<string, Promise<unknown>>()

/** アカウントごとの状態 (無ければ空で作る) */
export function privateBookmarkState(did: string): PrivateBookmarkState {
  // 代入式の値は元のオブジェクトなので、reactive を通したものを返す (画面に変化が伝わるように)
  states[did] ??= { loaded: false, loading: false, error: null, folders: [], infos: {} }
  return states[did]
}

/** テスト用: すべて忘れる */
export function resetPrivateBookmarks(): void {
  for (const k of Object.keys(states)) delete states[k]
  queues.clear()
  failedFolder = null
}

/** ログアウトしたアカウントの分をメモリから消す (#226。同じ端末を続けて使う人に残さない) */
export function forgetPrivateBookmarks(did: string): void {
  delete states[did]
  queues.delete(did)
  if (failedFolder?.did === did) failedFolder = null
}
onLogout(forgetPrivateBookmarks)

/** テスト用: 状態を持っているアカウント */
export function privateBookmarkAccounts(): string[] {
  return Object.keys(states)
}

/** アカウントごとに 1 本の列で順に実行する (前の処理が失敗しても次は動く) */
function enqueue<T>(did: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(did) ?? Promise.resolve()
  const next = prev.then(fn, fn)
  queues.set(
    did,
    next.catch(() => undefined),
  )
  return next
}

const sortFolders = (list: BookmarkFolder[]) =>
  [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.rkey.localeCompare(b.rkey))

/** 自分だけのスペースからフォルダと付加情報を読む */
export async function fetchPrivateBookmarks(
  agent: Agent,
  did: string,
): Promise<{ folders: BookmarkFolder[]; infos: Record<string, BookmarkInfo> }> {
  const space = await ensurePersonalSpace(agent, did)
  const [rawFolders, rawInfos] = await Promise.all([
    listOwnSpaceRecords(agent, did, space, BOOKMARK_FOLDER_COLLECTION, MAX_FOLDERS),
    listOwnSpaceRecords(agent, did, space, BOOKMARK_COLLECTION, MAX_BOOKMARK_INFOS),
  ])
  const folders = sortFolders(rawFolders.flatMap((r) => parseFolder(r.rkey, r.value) ?? []))
  const folderKeys = new Set(folders.map((f) => f.rkey))
  const infos: Record<string, BookmarkInfo> = {}
  for (const r of rawInfos) {
    const subject = (r.value as { subject?: unknown } | null)?.subject
    if (!isPostUri(subject)) continue
    const info = parseBookmarkInfo(r.rkey, r.value, await bookmarkInfoRkey(subject), folderKeys)
    if (info) infos[info.subject] = info
  }
  return { folders, infos }
}

/** 読み込む (読み込み済みなら force のときだけ読み直す) */
export function loadPrivateBookmarks(agent: Agent, did: string, force = false): Promise<void> {
  const st = privateBookmarkState(did)
  if (st.loaded && !force) return Promise.resolve()
  st.loading = true
  return enqueue(did, async () => {
    try {
      const data = await fetchPrivateBookmarks(agent, did)
      st.folders = data.folders
      st.infos = data.infos
      st.loaded = true
      st.error = null
    } catch (e) {
      st.error = e
      throw e
    } finally {
      st.loading = false
    }
  })
}

/** 状態に記録してから投げ直す (画面は st.error で理由を出す) */
async function tracked<T>(did: string, fn: () => Promise<T>): Promise<T> {
  const st = privateBookmarkState(did)
  try {
    const result = await fn()
    st.error = null
    return result
  } catch (e) {
    st.error = e
    throw e
  }
}

export class FolderLimitError extends Error {
  constructor() {
    super('Too many folders')
    this.name = 'FolderLimitError'
  }
}

/**
 * 失敗したフォルダの作成 (応答が失われて失敗に見えただけのとき、同じ名前で作り直しても 1 つになるように
 * rkey を使い回す。putRecord は同じ rkey なら上書き。いじわるテストの指摘)
 */
let failedFolder: { did: string; name: string; folder: BookmarkFolder } | null = null

export function createFolder(agent: Agent, did: string, name: string): Promise<BookmarkFolder> {
  return enqueue(did, () =>
    tracked(did, async () => {
      const st = privateBookmarkState(did)
      const clean = normalizeFolderName(name)
      if (!clean) throw new Error('Empty folder name')
      if (st.folders.length >= MAX_FOLDERS) throw new FolderLimitError()
      const space = await ensurePersonalSpace(agent, did)
      const retry = failedFolder && failedFolder.did === did && failedFolder.name === clean ? failedFolder.folder : null
      const folder: BookmarkFolder = retry ?? { rkey: newFolderRkey(), name: clean, createdAt: new Date().toISOString() }
      try {
        await putOwnSpaceRecord(agent, did, space, BOOKMARK_FOLDER_COLLECTION, folder.rkey, {
          name: folder.name,
          createdAt: folder.createdAt,
        })
      } catch (e) {
        failedFolder = { did, name: clean, folder }
        throw e
      }
      failedFolder = null
      st.folders = sortFolders([...st.folders.filter((f) => f.rkey !== folder.rkey), folder])
      return folder
    }),
  )
}

export function renameFolder(agent: Agent, did: string, rkey: string, name: string): Promise<void> {
  return enqueue(did, () =>
    tracked(did, async () => {
      const st = privateBookmarkState(did)
      const clean = normalizeFolderName(name)
      const current = st.folders.find((f) => f.rkey === rkey)
      if (!clean || !current) return
      const space = await ensurePersonalSpace(agent, did)
      await putOwnSpaceRecord(agent, did, space, BOOKMARK_FOLDER_COLLECTION, rkey, { name: clean, createdAt: current.createdAt })
      st.folders = st.folders.map((f) => (f.rkey === rkey ? { ...f, name: clean } : f))
    }),
  )
}

/** 付加情報のレコードを書く (フォルダもメモも無ければ消す) */
async function writeInfo(agent: Agent, did: string, space: string, info: BookmarkInfo | null, subject: string): Promise<void> {
  const rkey = await bookmarkInfoRkey(subject)
  if (!info || (!info.folder && !info.note)) {
    await deleteOwnSpaceRecord(agent, did, space, BOOKMARK_COLLECTION, rkey)
    return
  }
  await putOwnSpaceRecord(agent, did, space, BOOKMARK_COLLECTION, rkey, {
    subject,
    ...(info.folder ? { folder: info.folder } : {}),
    ...(info.note ? { note: info.note } : {}),
    createdAt: info.createdAt,
    updatedAt: info.updatedAt,
  })
}

/**
 * フォルダを消す。ブックマーク自体と、メモは残す (そのフォルダに入っていた付加情報から folder を外す)。
 * 外すのに失敗したものは、読み込むときに「フォルダなし」として扱われる。
 */
export function deleteFolder(agent: Agent, did: string, rkey: string): Promise<{ failed: number }> {
  return enqueue(did, () =>
    tracked(did, async () => {
      const st = privateBookmarkState(did)
      const space = await ensurePersonalSpace(agent, did)
      await deleteOwnSpaceRecord(agent, did, space, BOOKMARK_FOLDER_COLLECTION, rkey)
      st.folders = st.folders.filter((f) => f.rkey !== rkey)
      let failed = 0
      for (const info of Object.values(st.infos).filter((i) => i.folder === rkey)) {
        const next: BookmarkInfo = { ...info, updatedAt: new Date().toISOString() }
        delete next.folder
        try {
          await writeInfo(agent, did, space, next, info.subject)
        } catch (e) {
          if (e instanceof SpaceUnavailableError) throw e
          failed++
        }
        // 画面では、失敗したものもフォルダなしにする (フォルダはもう無い)
        if (next.note) st.infos[info.subject] = next
        else delete st.infos[info.subject]
      }
      return { failed }
    }),
  )
}

/** ブックマークの付加情報を保存する (フォルダもメモも空なら消す) */
export function saveBookmarkInfo(
  agent: Agent,
  did: string,
  subject: string,
  changes: { folder?: string | null; note?: string },
): Promise<void> {
  if (!isPostUri(subject)) return Promise.reject(new Error('Invalid post URI'))
  return enqueue(did, () =>
    tracked(did, async () => {
      const st = privateBookmarkState(did)
      const now = new Date().toISOString()
      const space = await ensurePersonalSpace(agent, did)
      // 書く前にサーバーの今の値を読み直し、変えた項目だけを差し替える (別のタブ・端末で変えたメモなどを
      // 古い値で上書きしない。いじわるテストの指摘)
      const rkey = await bookmarkInfoRkey(subject)
      const raw = await getOwnSpaceRecord(agent, did, space, BOOKMARK_COLLECTION, rkey)
      const fromServer = raw === null ? null : parseBookmarkInfo(rkey, raw, rkey, new Set(st.folders.map((f) => f.rkey)))
      const prev = raw === null ? undefined : (fromServer ?? st.infos[subject])
      const note = changes.note === undefined ? prev?.note : normalizeBookmarkNote(changes.note)
      const next: BookmarkInfo = { subject, createdAt: prev?.createdAt ?? now, updatedAt: now }
      if (changes.folder === undefined) {
        // フォルダを変えていないときは、サーバーの値をそのまま残す (他の端末で作った、この画面の知らないフォルダでも。
        // 再レビューの指摘)
        const serverFolder = raw !== null && typeof raw === 'object' ? (raw as { folder?: unknown }).folder : undefined
        const kept = isRecordKey(serverFolder) && serverFolder !== 'all' && serverFolder !== 'none' ? serverFolder : prev?.folder
        if (kept) next.folder = kept
      } else if (changes.folder && st.folders.some((f) => f.rkey === changes.folder)) {
        // 新しく選んだフォルダは、あるものだけ付ける (別の画面で消したものは付けない)
        next.folder = changes.folder
      }
      if (note) next.note = note
      await writeInfo(agent, did, space, next, subject)
      if (next.folder || next.note) st.infos[subject] = next
      else delete st.infos[subject]
    }),
  )
}

/**
 * 公式のブックマークを外したときに、付加情報も消す。
 * 失敗しても投げない (公式の操作は成功させる)。スペースが無い・使えないときも何もしない。
 */
export async function forgetBookmarkInfo(agent: Agent, did: string, subject: string): Promise<void> {
  if (!isPostUri(subject)) return
  try {
    await enqueue(did, async () => {
      await deleteOwnSpaceRecord(agent, did, personalSpaceRef(did), BOOKMARK_COLLECTION, await bookmarkInfoRkey(subject))
      const st = states[did]
      if (st) delete st.infos[subject]
    })
  } catch {
    // 消せなくても、一覧は公式のブックマークから作るので表示されない
  }
}

// ---- 絞り込み ----

/** 付加情報のフォルダ (無くなったフォルダは無いものとする) */
export function folderOf(state: Pick<PrivateBookmarkState, 'folders' | 'infos'>, subject: string): BookmarkFolder | null {
  const key = state.infos[subject]?.folder
  return key ? (state.folders.find((f) => f.rkey === key) ?? null) : null
}

export function matchesFolder(state: Pick<PrivateBookmarkState, 'folders' | 'infos'>, subject: string, filter: FolderFilter): boolean {
  if (filter === 'all') return true
  const folder = folderOf(state, subject)
  return filter === 'none' ? folder === null : folder?.rkey === filter
}
