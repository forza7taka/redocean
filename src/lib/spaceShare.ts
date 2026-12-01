import type { Agent } from '@atproto/api'
import { resolvePds } from '@/lib/agent'
import {
  CIRCLE_SPACE_TYPE,
  GROUP_SPACE_TYPE,
  PERSONAL_COLLECTIONS,
  SpaceUnavailableError,
  classifySpaceError,
  deleteOwnSpaceRecord,
  ensurePersonalSpace,
  listOwnSpaceRecords,
  parseSpaceRef,
  putOwnSpaceRecord,
  spaceCall,
} from '@/lib/space'
import { asError } from '@/types'

/**
 * 他の人と共有するスペース (メンバー制。#220 親しい友だち・#221 共同のリスト / 掲示板) の読み書き。
 *
 * 読む流れ (手元のテスト用 PDS で確認した):
 * 1. 自分の PDS で delegation token を得る (com.atproto.space.getDelegationToken)
 * 2. スペースの持ち主の PDS に、この端末で作った P-256 の鍵と一緒に出し、credential を得る
 *    (com.atproto.space.authorizeSpaceSync。メンバーでなければ断られる)
 * 3. 書いた人の PDS に、credential と署名つきで読みに行く (listRecords の audience は書いた人の DID、
 *    listWriters の audience は持ち主の DID)
 *
 * credential は 10 分で切れる。鍵はこのページを開いている間だけメモリに置く (保存しない)。
 * @atproto/space は大きいので、読むときだけ読み込む。
 */

/** 共有できるスペースの種類 (招待のリンクで受け付けるもの) */
export const SHARED_SPACE_TYPES: readonly string[] = [CIRCLE_SPACE_TYPE, GROUP_SPACE_TYPE]

export interface SharedSpaceRef {
  ref: string
  authority: string
  type: string
  skey: string
}

/** 招待のリンクなどで受け取った参照を確かめる (共有できる種類のスペースだけ) */
export function parseSharedRef(ref: unknown): SharedSpaceRef | null {
  const p = parseSpaceRef(ref)
  if (!p || !SHARED_SPACE_TYPES.includes(p.type)) return null
  return { ref: ref as string, ...p }
}

/** 招待のリンク (redocean の参加の画面)。参照だけを含み、秘密は含まない (読めるかはメンバー表で決まる) */
export function inviteUrl(ref: string, origin: string = window.location.origin): string {
  const url = new URL('/spaces/join', origin)
  url.searchParams.set('ref', ref)
  return url.href
}

// ---- credential ----

interface Credential {
  token: string
  expiresAt: number
  keypair: import('@atproto/crypto').P256Keypair
}

const credentials = new Map<string, Promise<Credential>>()
/** 期限の少し前に取り直す */
const CREDENTIAL_TTL_MS = 9 * 60 * 1000
/**
 * credential に結びつける鍵 (アカウントごとに別の鍵)。同じ鍵を使い回すと、スペースのサーバーから
 * 同じ端末の別のアカウントだと結びつけられるため
 */
const keypairs = new Map<string, Promise<import('@atproto/crypto').P256Keypair>>()

const loadSpaceLib = () => import('@atproto/space')

function keypair(viewer: string) {
  let kp = keypairs.get(viewer)
  if (!kp) {
    kp = import('@atproto/crypto').then(({ P256Keypair }) => P256Keypair.create({ exportable: false }))
    keypairs.set(viewer, kp)
    kp.catch(() => keypairs.delete(viewer))
  }
  return kp
}

/** 他の人の PDS への 1 回の問い合わせの時間切れ (応答を返さない PDS で画面が止まらないように) */
export const SPACE_FETCH_TIMEOUT_MS = 15_000
/** 他の人の PDS の応答の大きさの上限 (巨大な応答でメモリを使い切らないように) */
export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024

async function xrpcJson(url: URL, init: RequestInit): Promise<unknown> {
  let res: Response
  let text: string
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(SPACE_FETCH_TIMEOUT_MS) })
    const length = Number(res.headers.get('content-length'))
    if (Number.isFinite(length) && length > MAX_RESPONSE_BYTES) throw new Error('Response too large')
    text = await res.text()
  } catch (e) {
    throw new Error(`Network error: ${asError(e).message ?? String(e)}`, { cause: e })
  }
  if (text.length > MAX_RESPONSE_BYTES) throw new Error('Response too large')
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    parsed = {}
  }
  const body = (typeof parsed === 'object' && parsed !== null ? parsed : {}) as { error?: string; message?: string }
  if (!res.ok) {
    const err = Object.assign(new Error(body.message ?? `HTTP ${res.status}`), { status: res.status, error: body.error })
    throw classifySpaceError(err) ?? err
  }
  return body
}

/** スペースの credential を得る (この端末・このアカウント・このスペースごとに覚えておく) */
async function credentialFor(agent: Agent, viewer: string, ref: SharedSpaceRef): Promise<Credential> {
  const key = `${viewer}\n${ref.ref}`
  const cached = credentials.get(key)
  if (cached) {
    const c = await cached.catch(() => null)
    if (c && c.expiresAt > Date.now()) return c
  }
  const pending = (async () => {
    const kp = await keypair(viewer)
    const { data } = await spaceCall(() => agent.com.atproto.space.getDelegationToken({ space: ref.ref }))
    const pds = await resolvePds(ref.authority)
    const body = (await xrpcJson(new URL('/xrpc/com.atproto.space.authorizeSpaceSync', pds), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ space: ref.ref, credentialKey: kp.did(), delegationToken: data.token }),
    })) as { credential?: unknown }
    if (typeof body.credential !== 'string') throw new Error('No credential')
    return { token: body.credential, expiresAt: Date.now() + CREDENTIAL_TTL_MS, keypair: kp }
  })()
  credentials.set(key, pending)
  pending.catch(() => credentials.delete(key))
  return pending
}

/** credential と署名をつけて、スペースの API (読み取り) を呼ぶ */
async function signedQuery(
  cred: Credential,
  host: string,
  nsid: string,
  params: Record<string, string | undefined>,
  audience: string,
): Promise<unknown> {
  const { createSpaceSigHeaders } = await loadSpaceLib()
  const authorization = `Atproto-Space-Credential ${cred.token}`
  const { headers } = await createSpaceSigHeaders({
    authorization,
    audience: audience as `did:${string}:${string}`,
    keypair: cred.keypair,
  })
  const url = new URL(`/xrpc/${nsid}`, host)
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, v)
  return xrpcJson(url, { headers })
}

/** 招待されたスペースから外された・スペースが消された (credential を断られた) */
export function isAccessRevoked(e: unknown): boolean {
  const err = asError(e)
  return err.error === 'SpaceNotFound' || err.error === 'SpaceDeleted' || err.error === 'AccountNotAuthorized'
}

export interface SharedRecord {
  repo: string
  rkey: string
  value: unknown
}

const MAX_RECORDS_PER_REPO = 500
/** 1 人分を読むページ数の上限 (100 件ずつ) */
const MAX_PAGES_PER_REPO = 5
/** 全員分を読むときに、同時に問い合わせる人数 */
const READ_CONCURRENCY = 6

/**
 * スペースの中の、ある人 (repo) のコレクションを読む。
 * 自分の分は自分の PDS から直接、他の人の分は credential で読む。
 */
export async function listSharedRecords(
  agent: Agent,
  viewer: string,
  ref: SharedSpaceRef,
  repo: string,
  collection: string,
): Promise<SharedRecord[]> {
  if (repo === viewer) {
    return (await listOwnSpaceRecords(agent, viewer, ref.ref, collection, MAX_RECORDS_PER_REPO)).map((r) => ({ repo, ...r }))
  }
  const cred = await credentialFor(agent, viewer, ref)
  const host = await resolvePds(repo)
  const out: SharedRecord[] = []
  let cursor: string | undefined
  let pages = 0
  let received = 0
  do {
    pages++
    const data = (await signedQuery(
      cred,
      host,
      'com.atproto.space.listRecords',
      { space: ref.ref, repo, collection, limit: '100', cursor },
      repo,
    )) as { records?: { rkey?: unknown; value?: unknown }[]; cursor?: unknown }
    const records = Array.isArray(data.records) ? data.records.slice(0, 100) : []
    received += records.length
    for (const r of records) if (typeof r.rkey === 'string') out.push({ repo, rkey: r.rkey, value: r.value })
    // 他の人の PDS が同じ cursor や中身のないページを返し続けても止まるように、
    // 受け取った件数とページ数で数える (レビューの指摘)
    const next = records.length && typeof data.cursor === 'string' ? data.cursor : undefined
    cursor = next !== cursor ? next : undefined
  } while (cursor && received < MAX_RECORDS_PER_REPO && pages < MAX_PAGES_PER_REPO)
  return out.slice(0, MAX_RECORDS_PER_REPO)
}

const MAX_WRITERS = 200

/** スペースに書いたことのある人 (書いた人の集合) を持ち主の PDS から得る */
export async function listWriters(agent: Agent, viewer: string, ref: SharedSpaceRef): Promise<string[]> {
  const cred = await credentialFor(agent, viewer, ref)
  const host = await resolvePds(ref.authority)
  const data = (await signedQuery(cred, host, 'com.atproto.space.listWriters', { space: ref.ref, limit: '1000' }, ref.authority)) as {
    repos?: { $type?: unknown; repo?: unknown }[]
  }
  const repos = Array.isArray(data.repos) ? data.repos : []
  return repos
    .filter((r) => r.$type !== 'com.atproto.space.defs#repoRemoved' && typeof r.repo === 'string' && r.repo.startsWith('did:'))
    .map((r) => r.repo as string)
    .slice(0, MAX_WRITERS)
}

/** スペースの全員の分のコレクションを読む (読めなかった人は飛ばし、件数を返す) */
export async function listAllSharedRecords(
  agent: Agent,
  viewer: string,
  ref: SharedSpaceRef,
  collection: string,
): Promise<{ records: SharedRecord[]; failed: number }> {
  const writers = new Set(await listWriters(agent, viewer, ref))
  writers.add(ref.authority)
  // 自分の分は自分の PDS から直接読む (書いた直後で、書いた人の集合にまだ入っていなくても出す)
  writers.add(viewer)
  let failed = 0
  const queue = [...writers]
  const results: SharedRecord[][] = []
  // 同時に問い合わせる数を絞る (書いた人が多いスペースで、一度に大量の問い合わせを出さない)
  const worker = async () => {
    for (let repo = queue.shift(); repo; repo = queue.shift()) {
      results.push(
        await listSharedRecords(agent, viewer, ref, repo, collection).catch((e) => {
          if (e instanceof SpaceUnavailableError && e.reason === 'scope') throw e
          failed++
          return [] as SharedRecord[]
        }),
      )
    }
  }
  await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, queue.length) }, worker))
  return { records: results.flat(), failed }
}

// ---- 持ち主の操作 ----

/** メンバー制のスペースを作る (メンバー表は公開しない) */
export async function createSharedSpace(agent: Agent, type: string, skey?: string): Promise<SharedSpaceRef> {
  const { data } = await spaceCall(() =>
    agent.com.atproto.space.createSpace({
      spaceType: type,
      skey,
      policy: {
        $type: 'com.atproto.memberspace.policy',
        publicRead: false,
        publicWrite: false,
        publishMembers: false,
        publishPolicy: false,
      },
    }),
  )
  const parsed = parseSharedRef(data.space)
  if (!parsed) throw new Error('Unexpected space ref')
  return parsed
}

/** 自分が持ち主のスペースが、まだあるか (なければ false) */
export async function ownSpaceExists(agent: Agent, ref: string): Promise<boolean> {
  return spaceCall(async () => {
    try {
      await agent.com.atproto.space.getSpace({ space: ref })
      return true
    } catch (e) {
      if (asError(e).error === 'SpaceNotFound') return false
      throw e
    }
  })
}

export interface Member {
  did: string
  read: boolean
  write: boolean
}

export async function listMembers(agent: Agent, ref: string): Promise<Member[]> {
  return spaceCall(async () => {
    const out: Member[] = []
    let cursor: string | undefined
    do {
      const { data } = await agent.com.atproto.memberspace.listMembers({ space: ref, limit: 100, cursor })
      out.push(...data.members.map((m) => ({ did: m.did, read: m.read, write: m.write })))
      cursor = data.members.length ? data.cursor : undefined
    } while (cursor && out.length < 1000)
    return out
  })
}

/** メンバー表の一度の変更の上限 (lexicon の maxLength) */
export const MEMBERS_PER_CALL = 100

export async function putMembers(agent: Agent, ref: string, members: Member[]): Promise<void> {
  for (let i = 0; i < members.length; i += MEMBERS_PER_CALL) {
    const chunk = members.slice(i, i + MEMBERS_PER_CALL)
    await spaceCall(() => agent.com.atproto.memberspace.putMembers({ space: ref, members: chunk }))
  }
}

export async function removeMembers(agent: Agent, ref: string, dids: string[]): Promise<void> {
  for (let i = 0; i < dids.length; i += MEMBERS_PER_CALL) {
    const chunk = dids.slice(i, i + MEMBERS_PER_CALL)
    await spaceCall(() => agent.com.atproto.memberspace.removeMembers({ space: ref, dids: chunk }))
  }
}

export async function deleteSharedSpace(agent: Agent, ref: string): Promise<void> {
  await spaceCall(() => agent.com.atproto.space.deleteSpace({ space: ref }))
}

// ---- 参加したスペース (自分だけのスペースに覚える) ----

export interface JoinedSpace {
  ref: string
  type: string
  authority: string
  joinedAt: string
  /** 招待のリンクに付いていた名前など、自分用の表示名 (他の人には見えない) */
  label?: string
}

/** 参照から決まる rkey (同じスペースに二度参加しても 1 件になる) */
export async function joinedRkey(ref: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ref)))
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567'
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of digest) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  return out.slice(0, 32)
}

const MAX_LABEL = 100

/** 自分だけのスペースから、参加したスペースを読む (形の正しいものだけ) */
export async function listJoined(agent: Agent, did: string): Promise<JoinedSpace[]> {
  const space = await ensurePersonalSpace(agent, did)
  const rows = await listOwnSpaceRecords(agent, did, space, PERSONAL_COLLECTIONS.joinedSpace, 500)
  const out: JoinedSpace[] = []
  for (const row of rows) {
    const v = row.value as Record<string, unknown> | null
    const parsed = parseSharedRef(v?.space)
    if (!parsed || parsed.authority === did) continue
    out.push({
      ref: parsed.ref,
      type: parsed.type,
      authority: parsed.authority,
      joinedAt: typeof v?.joinedAt === 'string' ? v.joinedAt : '',
      label: typeof v?.label === 'string' ? v.label.slice(0, MAX_LABEL) : undefined,
    })
  }
  return out
}

export async function joinSpace(agent: Agent, did: string, ref: SharedSpaceRef, label?: string): Promise<void> {
  const space = await ensurePersonalSpace(agent, did)
  await putOwnSpaceRecord(agent, did, space, PERSONAL_COLLECTIONS.joinedSpace, await joinedRkey(ref.ref), {
    space: ref.ref,
    joinedAt: new Date().toISOString(),
    ...(label ? { label: label.slice(0, MAX_LABEL) } : {}),
  })
}

export async function leaveSpace(agent: Agent, did: string, ref: string): Promise<void> {
  const space = await ensurePersonalSpace(agent, did)
  await deleteOwnSpaceRecord(agent, did, space, PERSONAL_COLLECTIONS.joinedSpace, await joinedRkey(ref))
}
