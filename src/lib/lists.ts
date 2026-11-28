import { AtUri, RichText } from '@atproto/api'
import type { AppBskyGraphDefs, AppBskyGraphList } from '@atproto/api'
import type { RouteLocationRaw } from 'vue-router'
import { useAgent } from '@/lib/agent'
import { fetchMembers } from '@/lib/starterPack'

export type ListView = AppBskyGraphDefs.ListView
export type ListRecord = AppBskyGraphList.Record
/** 作成・編集できるリストの種類 (referencelist はスターターパック用なので扱わない) */
export type ListPurpose = 'app.bsky.graph.defs#curatelist' | 'app.bsky.graph.defs#modlist'

export const CURATE_LIST: ListPurpose = 'app.bsky.graph.defs#curatelist'
export const MOD_LIST: ListPurpose = 'app.bsky.graph.defs#modlist'

/** 名前の上限 (app.bsky.graph.list: name maxLength 64。lexicon の maxLength は UTF-8 のバイト数) */
export const MAX_LIST_NAME_BYTES = 64
/** 説明の上限 (description maxGraphemes 300 / maxLength 3000 バイト) */
export const MAX_LIST_DESCRIPTION_GRAPHEMES = 300
export const MAX_LIST_DESCRIPTION_BYTES = 3000

const COLLECTION = 'app.bsky.graph.list'
const ITEM_COLLECTION = 'app.bsky.graph.listitem'
const WRITE_CHUNK = 100

export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length
}

export function graphemeLength(text: string): number {
  return new RichText({ text }).graphemeLength
}

export interface ListInput {
  name: string
  description: string
  purpose: ListPurpose
}

export type ListInputError = 'nameRequired' | 'nameTooLong' | 'descriptionTooLong'

/** 入力を lexicon の上限で確かめる (問題がなければ null) */
export function validateListInput(input: Pick<ListInput, 'name' | 'description'>): ListInputError | null {
  const name = input.name.trim()
  if (!name) return 'nameRequired'
  if (utf8Length(name) > MAX_LIST_NAME_BYTES) return 'nameTooLong'
  const description = input.description.trim()
  if (graphemeLength(description) > MAX_LIST_DESCRIPTION_GRAPHEMES || utf8Length(description) > MAX_LIST_DESCRIPTION_BYTES) {
    return 'descriptionTooLong'
  }
  return null
}

export function isModList(list: { purpose: string }): boolean {
  return list.purpose === MOD_LIST
}

export function isCurateList(list: { purpose: string }): boolean {
  return list.purpose === CURATE_LIST
}

export function listUri(did: string, rkey: string): string {
  return `at://${did}/${COLLECTION}/${rkey}`
}

/** 画面のルート (/list/:handle/:rkey) */
export function listRoute(view: { uri: string; creator?: { handle: string } }): RouteLocationRaw {
  const u = new AtUri(view.uri)
  return { name: 'list', params: { handle: view.creator?.handle || u.host, rkey: u.rkey } }
}

/** bsky.app 上の共有用 URL */
export function listWebUrl(view: { uri: string; creator: { handle: string } }): string {
  return `https://bsky.app/profile/${view.creator.handle}/lists/${new AtUri(view.uri).rkey}`
}

/**
 * 保存する list レコードを作る (純粋関数。facets は呼び出し側で検出したものを渡す)。
 * 既存のレコードを渡すと、avatar・labels など画面で編集しない項目を引き継ぐ。
 */
export function buildListRecord(
  input: ListInput,
  createdAt: string,
  facets?: AppBskyGraphList.Record['descriptionFacets'],
  existing?: Partial<ListRecord>,
): ListRecord {
  const description = input.description.trim()
  const record: ListRecord = {
    ...(existing ?? {}),
    $type: COLLECTION,
    purpose: existing?.purpose ?? input.purpose,
    name: input.name.trim(),
    createdAt: existing?.createdAt ?? createdAt,
  }
  if (description) {
    record.description = description
    if (facets?.length) record.descriptionFacets = facets
    else delete record.descriptionFacets
  } else {
    delete record.description
    delete record.descriptionFacets
  }
  return record
}

export function buildListItemRecord(listUri: string, subject: string, createdAt: string) {
  return { $type: ITEM_COLLECTION, subject, list: listUri, createdAt }
}

async function detectFacets(description: string) {
  const text = description.trim()
  if (!text) return undefined
  const rt = new RichText({ text })
  await rt.detectFacets(useAgent())
  return rt.facets
}

export async function createList(myDid: string, input: ListInput): Promise<string> {
  const record = buildListRecord(input, new Date().toISOString(), await detectFacets(input.description))
  const { data } = await useAgent().com.atproto.repo.createRecord({ repo: myDid, collection: COLLECTION, record })
  return data.uri
}

/** 名前と説明を更新する (種類は変えない) */
export async function updateList(myDid: string, uri: string, input: Omit<ListInput, 'purpose'>): Promise<void> {
  const agent = useAgent()
  const rkey = new AtUri(uri).rkey
  const { data: current } = await agent.com.atproto.repo.getRecord({ repo: myDid, collection: COLLECTION, rkey })
  const existing = current.value as ListRecord
  const record = buildListRecord(
    { ...input, purpose: existing.purpose as ListPurpose },
    existing.createdAt,
    await detectFacets(input.description),
    existing,
  )
  await agent.com.atproto.repo.putRecord({ repo: myDid, collection: COLLECTION, rkey, swapRecord: current.cid, record })
}

/** リストを削除する (list レコードとメンバーの listitem) */
export async function deleteList(myDid: string, uri: string): Promise<void> {
  const agent = useAgent()
  const items = await fetchMembers(uri).catch(() => [])
  const writes = [uri, ...items.map((i) => i.uri)].map((u) => {
    const a = new AtUri(u)
    return { $type: 'com.atproto.repo.applyWrites#delete' as const, collection: a.collection, rkey: a.rkey }
  })
  for (let i = 0; i < writes.length; i += WRITE_CHUNK) {
    await agent.com.atproto.repo.applyWrites({ repo: myDid, writes: writes.slice(i, i + WRITE_CHUNK) })
  }
}

/** リストにユーザーを加える。戻り値は listitem の URI */
export async function addToList(myDid: string, list: string, subject: string): Promise<string> {
  const { data } = await useAgent().com.atproto.repo.createRecord({
    repo: myDid,
    collection: ITEM_COLLECTION,
    record: buildListItemRecord(list, subject, new Date().toISOString()),
  })
  return data.uri
}

export async function removeFromList(myDid: string, listItemUri: string): Promise<void> {
  await useAgent().com.atproto.repo.deleteRecord({ repo: myDid, collection: ITEM_COLLECTION, rkey: new AtUri(listItemUri).rkey })
}
