import { AtUri, RichText } from '@atproto/api'
import type { AppBskyGraphDefs, AppBskyGraphStarterpack, ComAtprotoRepoApplyWrites } from '@atproto/api'
import type { RouteLocationRaw } from 'vue-router'
import { useAgent } from '@/lib/agent'
import type { ProfileView } from '@/types'
import { parsePublicAtUri } from '@/lib/uri'

export type StarterPackViewBasic = AppBskyGraphDefs.StarterPackViewBasic
export type StarterPackView = AppBskyGraphDefs.StarterPackView
export type StarterPackRecord = AppBskyGraphStarterpack.Main

/** 名前の上限 (app.bsky.graph.starterpack: maxGraphemes 50) */
export const MAX_NAME_GRAPHEMES = 50
/** 説明の上限 (maxGraphemes 300) */
export const MAX_DESCRIPTION_GRAPHEMES = 300
/** おすすめフィードの上限 (feeds: maxLength 3) */
export const MAX_FEEDS = 3
/** メンバーの上限 (公式アプリと同じ 150 人。作成者自身を含む) */
export const MAX_MEMBERS = 150
/** applyWrites 1 回あたりの書き込み数 (PDS の上限 200 より余裕を持たせる) */
const WRITE_CHUNK = 100

const COLLECTION = 'app.bsky.graph.starterpack'

export function starterPackRecord(view: { record: unknown }): StarterPackRecord {
  return view.record as StarterPackRecord
}

/** 画面のルート (/starter-pack/:handle/:rkey。bsky.app と同じ形) */
export function starterPackRoute(view: { uri: string; creator: { handle: string; did: string } }): RouteLocationRaw {
  const u = new AtUri(view.uri)
  return { name: 'starterPack', params: { handle: view.creator.handle || u.host, rkey: u.rkey } }
}

export function starterPackUri(did: string, rkey: string): string {
  return `at://${did}/${COLLECTION}/${rkey}`
}

/** bsky.app 上の共有用 URL */
export function starterPackWebUrl(view: { uri: string; creator: { handle: string } }): string {
  return `https://bsky.app/starter-pack/${view.creator.handle}/${new AtUri(view.uri).rkey}`
}

/** applyWrites の書き込み (作成 / 削除) */
type Write =
  | (ComAtprotoRepoApplyWrites.Create & { $type: 'com.atproto.repo.applyWrites#create' })
  | (ComAtprotoRepoApplyWrites.Delete & { $type: 'com.atproto.repo.applyWrites#delete' })

async function applyInChunks(repo: string, writes: Write[]) {
  const agent = useAgent()
  for (let i = 0; i < writes.length; i += WRITE_CHUNK) {
    await agent.com.atproto.repo.applyWrites({ repo, writes: writes.slice(i, i + WRITE_CHUNK) })
  }
}

function listItemCreate(listUri: string, did: string, createdAt: string): Write {
  return {
    $type: 'com.atproto.repo.applyWrites#create',
    collection: 'app.bsky.graph.listitem',
    value: { $type: 'app.bsky.graph.listitem', subject: did, list: listUri, createdAt },
  }
}

/** 消してよいコレクション (スターターパック・リスト・メンバー) */
const DELETABLE = new Set(['app.bsky.graph.starterpack', 'app.bsky.graph.list', 'app.bsky.graph.listitem'])

/**
 * 削除の書き込みを作る。自分のリポジトリの、決まったコレクションの公開のレコードだけを対象にする。
 * AppView から来た URI が他人のレコードやスペースの URI でも、自分の別のレコードを消さないようにするため。
 */
export function ownDeleteWrites(myDid: string, uris: string[]): Write[] {
  return uris.flatMap((uri) => {
    const u = parsePublicAtUri(uri)
    if (!u || u.host !== myDid || !DELETABLE.has(u.collection) || !u.rkey) return []
    return [{ $type: 'com.atproto.repo.applyWrites#delete' as const, collection: u.collection, rkey: u.rkey }]
  })
}

/** スターターパックのリストの全メンバー (listitem の URI と DID) */
export async function fetchMembers(listUri: string): Promise<{ uri: string; subject: ProfileView }[]> {
  const agent = useAgent()
  const items: { uri: string; subject: ProfileView }[] = []
  let cursor: string | undefined
  do {
    const { data } = await agent.app.bsky.graph.getList({ list: listUri, cursor, limit: 100 })
    items.push(...data.items)
    cursor = data.cursor
  } while (cursor && items.length < 1000)
  return items
}

export interface StarterPackInput {
  name: string
  description: string
  /** メンバーの DID (作成者自身は自動で加える) */
  members: string[]
  feeds: string[]
}

async function descriptionWithFacets(description: string) {
  const text = description.trim()
  if (!text) return { description: undefined, descriptionFacets: undefined }
  const rt = new RichText({ text })
  await rt.detectFacets(useAgent())
  return { description: rt.text, descriptionFacets: rt.facets }
}

/**
 * スターターパックを作成する。
 * 公式アプリと同じく、参照用リスト (referencelist) とメンバーの listitem を作り、そのリストを指す starterpack レコードを作る。
 */
export async function createStarterPack(myDid: string, input: StarterPackInput): Promise<string> {
  const agent = useAgent()
  const createdAt = new Date().toISOString()
  const name = input.name.trim()
  const { data: list } = await agent.com.atproto.repo.createRecord({
    repo: myDid,
    collection: 'app.bsky.graph.list',
    record: { $type: 'app.bsky.graph.list', purpose: 'app.bsky.graph.defs#referencelist', name, createdAt },
  })
  const members = [myDid, ...input.members.filter((d) => d !== myDid)]
  await applyInChunks(
    myDid,
    members.map((did) => listItemCreate(list.uri, did, createdAt)),
  )
  const { data } = await agent.com.atproto.repo.createRecord({
    repo: myDid,
    collection: COLLECTION,
    record: {
      $type: COLLECTION,
      name,
      ...(await descriptionWithFacets(input.description)),
      list: list.uri,
      feeds: input.feeds.length ? input.feeds.map((uri) => ({ uri })) : undefined,
      createdAt,
    },
  })
  return data.uri
}

/** スターターパックを更新する (名前・説明・フィード、メンバーの追加と削除) */
export async function updateStarterPack(myDid: string, uri: string, input: StarterPackInput): Promise<void> {
  const agent = useAgent()
  const rkey = new AtUri(uri).rkey
  const { data: current } = await agent.com.atproto.repo.getRecord({ repo: myDid, collection: COLLECTION, rkey })
  const record = current.value as StarterPackRecord
  const name = input.name.trim()
  await agent.com.atproto.repo.putRecord({
    repo: myDid,
    collection: COLLECTION,
    rkey,
    swapRecord: current.cid,
    record: {
      ...record,
      $type: COLLECTION,
      name,
      ...(await descriptionWithFacets(input.description)),
      feeds: input.feeds.length ? input.feeds.map((u) => ({ uri: u })) : undefined,
    },
  })

  // リストの名前もそろえる
  const listUri = new AtUri(record.list)
  const { data: list } = await agent.com.atproto.repo.getRecord({ repo: myDid, collection: listUri.collection, rkey: listUri.rkey })
  await agent.com.atproto.repo.putRecord({
    repo: myDid,
    collection: listUri.collection,
    rkey: listUri.rkey,
    swapRecord: list.cid,
    record: { ...(list.value as object), name },
  })

  const existing = await fetchMembers(record.list)
  const wanted = new Set([myDid, ...input.members])
  const have = new Set(existing.map((i) => i.subject.did))
  const createdAt = new Date().toISOString()
  await applyInChunks(myDid, [
    ...ownDeleteWrites(
      myDid,
      existing.filter((i) => !wanted.has(i.subject.did)).map((i) => i.uri),
    ),
    ...[...wanted].filter((d) => !have.has(d)).map((d) => listItemCreate(record.list, d, createdAt)),
  ])
}

/** スターターパックを削除する (starterpack レコード、リスト、メンバーの listitem) */
export async function deleteStarterPack(myDid: string, view: StarterPackView): Promise<void> {
  const listUri = starterPackRecord(view).list
  const items = await fetchMembers(listUri).catch(() => [])
  await applyInChunks(myDid, ownDeleteWrites(myDid, [view.uri, listUri, ...items.map((i) => i.uri)]))
}

/**
 * まだフォローしていないメンバーをまとめてフォローする。
 * follow レコードの via にスターターパックを記録する (公式アプリと同じ)。戻り値はフォローした人数。
 */
export async function followAll(myDid: string, view: StarterPackView, members: ProfileView[]): Promise<number> {
  const targets = members.filter((m) => m.did !== myDid && !m.viewer?.following && !m.viewer?.blocking && !m.viewer?.blockedBy)
  const createdAt = new Date().toISOString()
  await applyInChunks(
    myDid,
    targets.map((m) => ({
      $type: 'com.atproto.repo.applyWrites#create',
      collection: 'app.bsky.graph.follow',
      value: { $type: 'app.bsky.graph.follow', subject: m.did, createdAt, via: { uri: view.uri, cid: view.cid } },
    })),
  )
  return targets.length
}
