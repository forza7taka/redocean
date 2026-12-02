import type { Agent } from '@atproto/api'
import { asError } from '@/types'

/**
 * Bluesky の「スペース」(権限付きのデータ、proposal 0016) を使うための共通部分 (#217〜#221)。
 *
 * - スペースは、許可した人・アプリだけが読み書きできるレコードの集まり。データは各参加者の PDS に置く。
 * - 暗号化ではない (アクセス制御だけ)。PDS の運営者や許可したアプリは中身を読める。
 * - 2026-12 に公開ベータ。仕様の変更やサーバーの対応状況により、使えなくなることがある。
 *   画面には必ず SpaceNotice (注意書き) を出す。
 */

const NS = 'org.forza7.redocean'

/** 自分だけのスペース (設定・端末のデータ・非公開のブックマーク) */
export const PERSONAL_SPACE_TYPE = `${NS}.personal`
export const PERSONAL_SKEY = 'self'

/** 自分だけのスペースに置くコレクション */
export const PERSONAL_COLLECTIONS = {
  /** 設定の同期 (#217) */
  settings: `${NS}.settings`,
  /** 端末だけのデータの同期 (#218) */
  deviceData: `${NS}.deviceData`,
  /** 非公開のブックマーク (#219) */
  bookmark: `${NS}.bookmark`,
  /** 非公開のブックマークのフォルダ (#219) */
  bookmarkFolder: `${NS}.bookmarkFolder`,
  /** 参加したスペース (親しい友だち・共同のリスト / 掲示板。#220・#221) */
  joinedSpace: `${NS}.joinedSpace`,
} as const

/** 親しい友だちだけの投稿 (#220)。作者がスペースの持ち主で、メンバーが読める */
export const CIRCLE_SPACE_TYPE = `${NS}.circle`
export const CIRCLE_COLLECTIONS = { post: `${NS}.circlePost` } as const

/** 共同で作るリスト・招待制の掲示板 (#221)。メンバーがそれぞれ自分の PDS に書く */
export const GROUP_SPACE_TYPE = `${NS}.group`
export const GROUP_COLLECTIONS = {
  /** 名前・説明・種類 (持ち主だけが書く) */
  info: `${NS}.groupInfo`,
  listItem: `${NS}.groupListItem`,
  note: `${NS}.groupNote`,
} as const

const query = (params: [string, string][]) => params.map(([k, v]) => `${k}=${v}`).join('&')

/**
 * スペースを使う機能をオンにしたときに追加で求める OAuth の権限。
 * - authority を省くと「自分が持ち主のスペース」(self) になる。
 * - 他の人のスペース (招待されたもの) は authority=* で、種類を redocean のものに限る。
 * client metadata の scope にも書く (求める権限は、metadata の範囲内でなければならない)。
 * どの権限にも collection を書く。省くと、PDS がスペースの種類の宣言 (lexicon) を引きに行き、
 * redocean は宣言を公開していないため、認可が "Unable to retrieve space declarations" で失敗する (手元の PDS で確認)。
 */
export const SPACE_SCOPES: readonly string[] = [
  `space:${PERSONAL_SPACE_TYPE}?${query([
    ['skey', PERSONAL_SKEY],
    ...Object.values(PERSONAL_COLLECTIONS).map((c): [string, string] => ['collection', c]),
    ['manage', 'create'],
    ['manage', 'delete'],
  ])}`,
  `space:${CIRCLE_SPACE_TYPE}?${query([
    ['collection', CIRCLE_COLLECTIONS.post],
    ['manage', 'create'],
    ['manage', 'update'],
    ['manage', 'delete'],
  ])}`,
  `space:${CIRCLE_SPACE_TYPE}?${query([
    ['authority', '*'],
    ['collection', CIRCLE_COLLECTIONS.post],
    ['action', 'read'],
  ])}`,
  `space:${GROUP_SPACE_TYPE}?${query([
    ...Object.values(GROUP_COLLECTIONS).map((c): [string, string] => ['collection', c]),
    ['manage', 'create'],
    ['manage', 'update'],
    ['manage', 'delete'],
  ])}`,
  `space:${GROUP_SPACE_TYPE}?${query([
    ['authority', '*'],
    ...Object.values(GROUP_COLLECTIONS).map((c): [string, string] => ['collection', c]),
  ])}`,
]

/** 付与された権限 (空白区切り) に、redocean のスペースの権限がそろっているか */
export function hasSpaceScopes(granted: string | null | undefined): boolean {
  if (!granted) return false
  const tokens = granted.split(/\s+/)
  // 付与された権限は authority=self が DID に置き換わり、引数の順序も正規化されるため、種類ごとに確かめる
  return [PERSONAL_SPACE_TYPE, CIRCLE_SPACE_TYPE, GROUP_SPACE_TYPE].every((type) =>
    tokens.some((t) => t === `space:${type}` || t.startsWith(`space:${type}?`)),
  )
}

/** スペースの参照 (at:space/<持ち主の DID>/<種類>/<skey>) */
export function spaceRef(authority: string, type: string, skey: string): string {
  return `at:space/${authority}/${type}/${skey}`
}

export const personalSpaceRef = (did: string) => spaceRef(did, PERSONAL_SPACE_TYPE, PERSONAL_SKEY)

/** スペースの参照を分解する (形が違えば null) */
export function parseSpaceRef(ref: unknown): { authority: string; type: string; skey: string } | null {
  if (typeof ref !== 'string' || ref.length > 512) return null
  const m = /^at:space\/(did:[a-z]+:[a-zA-Z0-9._:%-]+)\/([a-zA-Z][a-zA-Z0-9.-]*[a-zA-Z0-9])\/([a-zA-Z0-9._:~-]{1,512})$/.exec(ref)
  if (!m || m[3] === '.' || m[3] === '..') return null
  return { authority: m[1]!, type: m[2]!, skey: m[3]! }
}

/** スペースの機能がこのサーバー・このログインでは使えないことを表す */
export class SpaceUnavailableError extends Error {
  constructor(
    readonly reason: 'unsupported' | 'scope' | 'other',
    options?: ErrorOptions,
  ) {
    super(`Space unavailable: ${reason}`, options)
    this.name = 'SpaceUnavailableError'
  }
}

/**
 * スペースの API のエラーを、使えない理由に分類する。
 * - サーバーがスペースに対応していない (古い PDS): 404 / 501・XRPCNotSupported・MethodNotImplemented
 * - 権限が足りない (同意していない・アプリパスワード): ScopeMissingError・403
 */
export function classifySpaceError(e: unknown): SpaceUnavailableError | null {
  const err = asError(e)
  if (err.error === 'XRPCNotSupported' || err.error === 'MethodNotImplemented' || err.status === 501) {
    return new SpaceUnavailableError('unsupported', { cause: e })
  }
  if (err.status === 404 && !err.error?.endsWith('NotFound')) return new SpaceUnavailableError('unsupported', { cause: e })
  if (err.error === 'ScopeMissingError' || err.error === 'InsufficientScope' || err.status === 403) {
    return new SpaceUnavailableError('scope', { cause: e })
  }
  return null
}

/** スペースの API を呼び、使えない理由が分かるエラーは SpaceUnavailableError にして投げる */
export async function spaceCall<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    throw classifySpaceError(e) ?? e
  }
}

const isNotFound = (e: unknown, name: string) => asError(e).error === name

/** 自分だけのスペースを用意する (なければ作る)。参照を返す */
export async function ensurePersonalSpace(agent: Agent, did: string): Promise<string> {
  const space = personalSpaceRef(did)
  return spaceCall(async () => {
    try {
      await agent.com.atproto.space.getSpace({ space })
      return space
    } catch (e) {
      if (!isNotFound(e, 'SpaceNotFound')) throw e
    }
    try {
      await agent.com.atproto.space.createSpace({
        spaceType: PERSONAL_SPACE_TYPE,
        skey: PERSONAL_SKEY,
        policy: { $type: 'com.atproto.personalspace.policy' },
      })
    } catch (e) {
      // 別の画面・端末が先に作った場合
      if (!isNotFound(e, 'SpaceAlreadyExists')) throw e
    }
    return space
  })
}

/** 自分のスペースのレコードを読む (なければ null) */
export async function getOwnSpaceRecord(
  agent: Agent,
  did: string,
  space: string,
  collection: string,
  rkey: string,
): Promise<unknown | null> {
  return spaceCall(async () => {
    try {
      const { data } = await agent.com.atproto.space.getRecord({ space, repo: did, collection, rkey })
      return data.value
    } catch (e) {
      if (isNotFound(e, 'RecordNotFound') || isNotFound(e, 'SpaceNotFound')) return null
      throw e
    }
  })
}

/** 自分のスペースにレコードを書く (独自のレコードなので lexicon による検証はしない) */
export async function putOwnSpaceRecord(
  agent: Agent,
  did: string,
  space: string,
  collection: string,
  rkey: string,
  record: Record<string, unknown>,
): Promise<void> {
  await spaceCall(() =>
    agent.com.atproto.space.putRecord({ space, repo: did, collection, rkey, record: { $type: collection, ...record }, validate: false }),
  )
}

export async function deleteOwnSpaceRecord(agent: Agent, did: string, space: string, collection: string, rkey: string): Promise<void> {
  await spaceCall(async () => {
    try {
      await agent.com.atproto.space.deleteRecord({ space, repo: did, collection, rkey })
    } catch (e) {
      if (!isNotFound(e, 'RecordNotFound')) throw e
    }
  })
}

export interface SpaceRecordEntry {
  rkey: string
  value: unknown
}

/** 自分のスペースのコレクションを全部読む (上限 limit 件) */
export async function listOwnSpaceRecords(
  agent: Agent,
  did: string,
  space: string,
  collection: string,
  limit = 1000,
): Promise<SpaceRecordEntry[]> {
  return spaceCall(async () => {
    const out: SpaceRecordEntry[] = []
    let cursor: string | undefined
    do {
      let data
      try {
        ;({ data } = await agent.com.atproto.space.listRecords({ space, repo: did, collection, limit: 100, cursor }))
      } catch (e) {
        if (isNotFound(e, 'SpaceNotFound') || isNotFound(e, 'RepoNotFound')) return out
        throw e
      }
      for (const r of data.records) out.push({ rkey: r.rkey, value: r.value })
      cursor = data.records.length ? data.cursor : undefined
    } while (cursor && out.length < limit)
    return out.slice(0, limit)
  })
}
