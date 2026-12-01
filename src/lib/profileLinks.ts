import { RichText } from '@atproto/api'
import { parsePublicAtUri } from '@/lib/uri'
import type { Agent, AppBskyActorLink, AppBskyActorProfile, ComAtprotoRepoApplyWrites, ComAtprotoRepoStrongRef } from '@atproto/api'

/** プロフィールのリンク (app.bsky.actor.link) の編集 */

export const LINK_COLLECTION = 'app.bsky.actor.link'
const PROFILE_COLLECTION = 'app.bsky.actor.profile'
/** プロフィールに載せられるリンクの数 (app.bsky.actor.profile の links: maxLength 10) */
export const MAX_LINKS = 10
/** リンクの名前の上限 (app.bsky.actor.link の title: maxGraphemes 40 / maxLength 320 バイト) */
export const MAX_TITLE_GRAPHEMES = 40
export const MAX_TITLE_BYTES = 320
/** URL の長さの目安 (lexicon に上限はないが、極端に長いものは受け付けない) */
export const MAX_URL_LENGTH = 2048

export type LinkRecord = AppBskyActorLink.Record
export type StrongRef = ComAtprotoRepoStrongRef.Main

/** 編集中のリンク。uri / cid / record は保存済みのものだけが持つ */
export interface EditableLink {
  /** 画面での識別用 (v-for の key) */
  key: string
  url: string
  title: string
  uri?: string
  cid?: string
  record?: LinkRecord
}

export type LinkUrlError = 'required' | 'invalid' | 'notHttps' | 'tooLong'
export type LinkTitleError = 'tooLong'

let keySeq = 0
export const newLinkKey = () => `link-${++keySeq}`

/** 入力された URL を整える。スキームがなければ https:// を補う */
export function normalizeLinkUrl(input: string): string {
  const v = input.trim()
  if (!v) return ''
  return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`
}

/** リンク先の URL を検証する (lexicon の説明どおり https のみ) */
export function validateLinkUrl(url: string): LinkUrlError | null {
  if (!url) return 'required'
  if (url.length > MAX_URL_LENGTH) return 'tooLong'
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return 'invalid'
  }
  if (u.protocol !== 'https:') return 'notHttps'
  // 「https://」だけ、ホスト名に空白を含むものなどは不正とする
  if (!u.hostname || /\s/.test(url)) return 'invalid'
  return null
}

const utf8Length = (s: string) => new TextEncoder().encode(s).length

export function validateLinkTitle(title: string): LinkTitleError | null {
  const v = title.trim()
  if (new RichText({ text: v }).graphemeLength > MAX_TITLE_GRAPHEMES || utf8Length(v) > MAX_TITLE_BYTES) return 'tooLong'
  return null
}

/** 表示用の名前 (名前がなければドメイン) */
export function linkLabel(link: { url: string; title?: string }): string {
  if (link.title?.trim()) return link.title.trim()
  try {
    return new URL(link.url).hostname
  } catch {
    return link.url
  }
}

/** 並べ替え (範囲外は何もしない)。新しい配列を返す */
export function moveLink<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(to, 0, item as T)
  return next
}

/** 保存済みのリンクから変更があるか */
export function isLinkChanged(link: EditableLink): boolean {
  if (!link.record) return true
  return link.record.url !== link.url || (link.record.title ?? '') !== link.title.trim()
}

/** 書き込むリンクのレコード。既存のものは createdAt・自己ラベルを保ち、URL が変わったらアイコンを外す */
export function buildLinkRecord(link: EditableLink, createdAt: string): LinkRecord {
  const base: Partial<LinkRecord> = link.record ? { ...link.record } : {}
  const record: LinkRecord = {
    ...base,
    $type: LINK_COLLECTION,
    url: link.url,
    createdAt: base.createdAt ?? createdAt,
  }
  const title = link.title.trim()
  if (title) record.title = title
  else delete record.title
  if (link.record && link.record.url !== link.url) delete record.icon
  return record
}

type Create = ComAtprotoRepoApplyWrites.Create & { $type: 'com.atproto.repo.applyWrites#create' }
type Update = ComAtprotoRepoApplyWrites.Update & { $type: 'com.atproto.repo.applyWrites#update' }
type Delete = ComAtprotoRepoApplyWrites.Delete & { $type: 'com.atproto.repo.applyWrites#delete' }

export interface LinkSavePlan {
  /** 作成・更新 (links の何番目か) */
  writes: { index: number; write: Create | Update }[]
  /** プロフィールから外したリンクの削除 (プロフィールの更新後に行う) */
  deletes: Delete[]
}

/**
 * 保存の計画を立てる。
 * @param originalUris 読み込んだときにプロフィールに載っていたリンクの URI
 */
export function planLinkSave(links: EditableLink[], originalUris: string[], createdAt: string, did: string): LinkSavePlan {
  const writes: LinkSavePlan['writes'] = []
  links.forEach((link, index) => {
    if (!isLinkChanged(link)) return
    const value = buildLinkRecord(link, createdAt)
    // 自分のリポジトリのレコードだけを書き換える。それ以外は新しく作る
    const own = parsePublicAtUri(link.uri)
    if (own && own.host === did && own.collection === LINK_COLLECTION) {
      writes.push({ index, write: { $type: 'com.atproto.repo.applyWrites#update', collection: LINK_COLLECTION, rkey: own.rkey, value } })
    } else {
      writes.push({ index, write: { $type: 'com.atproto.repo.applyWrites#create', collection: LINK_COLLECTION, value } })
    }
  })
  const kept = new Set(links.map((l) => l.uri).filter(Boolean))
  const deletes: Delete[] = []
  for (const uri of originalUris) {
    if (kept.has(uri)) continue
    const u = parsePublicAtUri(uri)
    if (!u || u.host !== did || u.collection !== LINK_COLLECTION) continue
    deletes.push({ $type: 'com.atproto.repo.applyWrites#delete', collection: LINK_COLLECTION, rkey: u.rkey })
  }
  return { writes, deletes }
}

/** プロフィールの links (表示順の strongRef)。書き込んだものは結果の uri / cid を使う */
export function buildLinkRefs(links: EditableLink[], written: Map<number, StrongRef>): StrongRef[] {
  return links.flatMap((link, index) => {
    const ref = written.get(index) ?? (link.uri && link.cid ? { uri: link.uri, cid: link.cid } : null)
    return ref ? [{ uri: ref.uri, cid: ref.cid }] : []
  })
}

/** プロフィールのレコードに links を反映する (他のフィールドはそのまま) */
export function withProfileLinks<T extends { links?: StrongRef[] }>(profile: T, refs: StrongRef[]): T {
  const next = { ...profile }
  if (refs.length) next.links = refs
  else delete next.links
  return next
}

/** 自分のプロフィールに載っているリンクを読み込む (表示順) */
export async function loadProfileLinks(agent: Agent, did: string): Promise<EditableLink[]> {
  let refs: StrongRef[]
  try {
    const { data } = await agent.com.atproto.repo.getRecord({ repo: did, collection: PROFILE_COLLECTION, rkey: 'self' })
    const value = data.value as AppBskyActorProfile.Record
    refs = Array.isArray(value.links) ? value.links.filter((r) => typeof r?.uri === 'string' && typeof r?.cid === 'string') : []
  } catch (e) {
    // プロフィールのレコードがまだない
    if ((e as { error?: string }).error === 'RecordNotFound') return []
    throw e
  }
  const loaded = await Promise.all(
    refs.slice(0, MAX_LINKS).map(async (ref): Promise<EditableLink | null> => {
      const u = parsePublicAtUri(ref.uri)
      if (!u || u.collection !== LINK_COLLECTION) return null
      try {
        const { data } = await agent.com.atproto.repo.getRecord({ repo: u.host, collection: LINK_COLLECTION, rkey: u.rkey })
        const record = data.value as LinkRecord
        if (typeof record.url !== 'string') return null
        return {
          key: newLinkKey(),
          url: record.url,
          title: typeof record.title === 'string' ? record.title : '',
          uri: ref.uri,
          cid: data.cid ?? ref.cid,
          record,
        }
      } catch {
        // 消えたリンクは一覧から外す (保存するとプロフィールからも外れる)
        return null
      }
    }),
  )
  return loaded.filter((l): l is EditableLink => l !== null)
}

/** リンクの作成・更新を書き込み、links の何番目に何を書いたかを返す */
export async function writeLinks(agent: Agent, did: string, plan: LinkSavePlan): Promise<Map<number, StrongRef>> {
  const written = new Map<number, StrongRef>()
  if (!plan.writes.length) return written
  const { data } = await agent.com.atproto.repo.applyWrites({ repo: did, writes: plan.writes.map((w) => w.write) })
  const results = data.results ?? []
  plan.writes.forEach((w, i) => {
    const r = results[i] as { uri?: string; cid?: string } | undefined
    if (r?.uri && r.cid) written.set(w.index, { uri: r.uri, cid: r.cid })
  })
  if (written.size !== plan.writes.length) throw new Error('applyWrites returned no results')
  return written
}

export async function deleteLinks(agent: Agent, did: string, plan: LinkSavePlan): Promise<void> {
  if (!plan.deletes.length) return
  await agent.com.atproto.repo.applyWrites({ repo: did, writes: plan.deletes })
}
