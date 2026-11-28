/**
 * 記事リンクカードの詳細 (#113)。
 * AppView が返す app.bsky.embed.external#viewExternal の createdAt (公開日)・readingTime (読了時間)・
 * source (配信元)・associatedProfiles (書き手) を、表示してよい形に検証して取り出す。
 */
import { safeHttpUrl } from './uri'

/** 表示する書き手の数の上限 (カードを長くしないため) */
export const MAX_AUTHORS = 3
/** 読了時間として表示する上限 (分)。それより大きい値は不正として扱う */
const MAX_READING_MINUTES = 24 * 60
/** 配信元・書き手の名前の長さの上限 (表示の崩れを防ぐ) */
const MAX_NAME = 100

export interface ExternalAuthor {
  did: string
  name: string
  handle: string
  avatar: string | null
}

export interface ExternalDetails {
  /** 配信元の名前 */
  source: string | null
  /** 配信元のアイコン (http(s) のみ) */
  sourceIcon: string | null
  /** 公開日 (ISO 8601。正しい日時のときだけ) */
  publishedAt: string | null
  /** 読了時間 (分。1 以上の整数のときだけ) */
  readingTime: number | null
  /** 書き手 (最大 MAX_AUTHORS 人) */
  authors: ExternalAuthor[]
  /** 表示しきれなかった書き手の数 */
  moreAuthors: number
}

interface ViewExternalLike {
  createdAt?: unknown
  readingTime?: unknown
  source?: unknown
  associatedProfiles?: unknown
}

function text(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!s) return null
  return s.length > MAX_NAME ? `${s.slice(0, MAX_NAME)}…` : s
}

function validDate(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : v
}

export interface ExternalDetailsOptions {
  /** 書き手のアバターを隠すか (ラベルによるモデレーション。呼び出し側で profileModeration の avatar を判定する) */
  hideAvatar?: (profile: object) => boolean
}

interface ViewerLike {
  blocking?: unknown
  blockedBy?: unknown
  muted?: unknown
}

/**
 * 詳細を取り出す。表示するものがなければ null。
 * 書き手のうち、ブロックしている・されている人は出さない。ミュートしている人は名前だけ (アバターなし) にする。
 */
export function externalDetails(value: unknown, options: ExternalDetailsOptions = {}): ExternalDetails | null {
  if (!value || typeof value !== 'object') return null
  const view = value as ViewExternalLike
  const src = view.source && typeof view.source === 'object' ? (view.source as { title?: unknown; icon?: unknown }) : null
  const source = text(src?.title)
  const sourceIcon = source && typeof src?.icon === 'string' ? safeHttpUrl(src.icon) : null
  const publishedAt = validDate(view.createdAt)
  const rt = view.readingTime
  const readingTime = typeof rt === 'number' && Number.isInteger(rt) && rt >= 1 && rt <= MAX_READING_MINUTES ? rt : null

  const all: ExternalAuthor[] = []
  const seen = new Set<string>()
  for (const p of Array.isArray(view.associatedProfiles) ? view.associatedProfiles : []) {
    const prof = p as { did?: unknown; handle?: unknown; displayName?: unknown; avatar?: unknown; viewer?: unknown } | null
    if (!prof || typeof prof.did !== 'string' || !prof.did.startsWith('did:') || seen.has(prof.did)) continue
    const viewer = prof.viewer && typeof prof.viewer === 'object' ? (prof.viewer as ViewerLike) : {}
    if (viewer.blocking || viewer.blockedBy) continue
    const handle = typeof prof.handle === 'string' ? prof.handle : ''
    const name = text(prof.displayName) ?? text(handle)
    if (!name) continue
    seen.add(prof.did)
    const hidden = Boolean(viewer.muted) || Boolean(options.hideAvatar?.(prof))
    all.push({ did: prof.did, name, handle, avatar: !hidden && typeof prof.avatar === 'string' ? safeHttpUrl(prof.avatar) : null })
  }
  const authors = all.slice(0, MAX_AUTHORS)
  if (!source && !publishedAt && !readingTime && !authors.length) return null
  return { source, sourceIcon, publishedAt, readingTime, authors, moreAuthors: all.length - authors.length }
}

/** 公開日の表示 (年月日) */
export function formatPublishedDate(iso: string, locale: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(d)
}
