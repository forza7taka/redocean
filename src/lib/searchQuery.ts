/**
 * 投稿検索 (app.bsky.feed.searchPosts) の検索語を組み立てる・読み取る。
 *
 * Bluesky の検索語は次の演算子を受け付ける (Bluesky の検索のヒントより):
 * from:・mentions:・lang:・domain:・since:・until:、"完全一致"、-除外、#ハッシュタグ。
 * 画面の「詳細検索」はこの文字列を組み立てるだけで、検索自体は従来どおり q で行う。
 */

export interface SearchFields {
  /** すべて含む語 (空白区切り) */
  words: string
  /** 完全に一致する語句 */
  phrase: string
  /** 含まない語 (空白区切り) */
  exclude: string
  /** ハッシュタグ (空白区切り、# はあってもなくてもよい) */
  tags: string
  /** 投稿者 (ハンドル・DID・me) */
  from: string
  /** メンションしている相手 (ハンドル・DID) */
  mentions: string
  /** 言語 (BCP-47 の言語コード) */
  lang: string
  /** リンク先のドメイン */
  domain: string
  /** この日以降 (YYYY-MM-DD) */
  since: string
  /** この日より前 (YYYY-MM-DD) */
  until: string
}

export const EMPTY_SEARCH_FIELDS: SearchFields = {
  words: '',
  phrase: '',
  exclude: '',
  tags: '',
  from: '',
  mentions: '',
  lang: '',
  domain: '',
  since: '',
  until: '',
}

const HANDLE_RE = /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/
const DID_RE = /^did:[a-z]+:[a-zA-Z0-9._:%-]{1,2000}$/
const LANG_RE = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/
const DOMAIN_RE = /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** ハンドルまたは DID か (先頭の @ は取り除く)。正しくなければ null */
export function normalizeActor(value: string, allowMe = false): string | null {
  const v = value.trim().replace(/^@/, '')
  if (!v) return null
  if (allowMe && v.toLowerCase() === 'me') return 'me'
  if (DID_RE.test(v)) return v
  if (v.length <= 253 && HANDLE_RE.test(v)) return v.toLowerCase()
  return null
}

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export function isValidLang(value: string): boolean {
  return LANG_RE.test(value)
}

export function isValidDomain(value: string): boolean {
  return value.length <= 253 && DOMAIN_RE.test(value)
}

/** 入力の誤り (項目名の一覧)。空なら組み立てられる */
export function searchFieldErrors(f: SearchFields): (keyof SearchFields)[] {
  const errors: (keyof SearchFields)[] = []
  if (f.from.trim() && !normalizeActor(f.from, true)) errors.push('from')
  if (f.mentions.trim() && !normalizeActor(f.mentions)) errors.push('mentions')
  if (f.lang.trim() && !isValidLang(f.lang.trim())) errors.push('lang')
  if (f.domain.trim() && !isValidDomain(f.domain.trim())) errors.push('domain')
  if (f.since.trim() && !isValidDate(f.since.trim())) errors.push('since')
  if (f.until.trim() && !isValidDate(f.until.trim())) errors.push('until')
  return errors
}

const splitWords = (s: string) => s.split(/\s+/).filter(Boolean)

/** 入力から検索語を組み立てる。正しくない項目は含めない */
export function buildSearchQuery(f: SearchFields): string {
  const parts: string[] = []
  parts.push(...splitWords(f.words))
  const phrase = f.phrase.replace(/"/g, '').trim()
  if (phrase) parts.push(`"${phrase}"`)
  for (const w of splitWords(f.exclude)) parts.push(`-${w.replace(/^-+/, '')}`)
  for (const tag of splitWords(f.tags)) {
    const t = tag.replace(/^[#＃]+/, '')
    if (t) parts.push(`#${t}`)
  }
  const from = normalizeActor(f.from, true)
  if (from) parts.push(`from:${from}`)
  const mentions = normalizeActor(f.mentions)
  if (mentions) parts.push(`mentions:${mentions}`)
  const lang = f.lang.trim()
  if (lang && isValidLang(lang)) parts.push(`lang:${lang}`)
  const domain = f.domain.trim().toLowerCase()
  if (domain && isValidDomain(domain)) parts.push(`domain:${domain}`)
  const since = f.since.trim()
  if (since && isValidDate(since)) parts.push(`since:${since}`)
  const until = f.until.trim()
  if (until && isValidDate(until)) parts.push(`until:${until}`)
  return parts.filter((p) => p !== '-').join(' ')
}

/** 検索語を項目に分ける (詳細検索の入力欄に今の検索語を入れるため) */
export function parseSearchQuery(q: string): SearchFields {
  const f: SearchFields = { ...EMPTY_SEARCH_FIELDS }
  const words: string[] = []
  const exclude: string[] = []
  const tags: string[] = []
  const phrases: string[] = []
  const tokens = q.match(/"[^"]*"|\S+/g) ?? []
  for (const token of tokens) {
    if (token.startsWith('"')) {
      const p = token.replace(/"/g, '').trim()
      if (p) phrases.push(p)
      continue
    }
    const m = /^(from|to|mentions|lang|domain|since|until):(.+)$/i.exec(token)
    if (m) {
      const key = m[1].toLowerCase()
      const value = m[2]
      if (key === 'from') f.from = value
      else if (key === 'to' || key === 'mentions') f.mentions = value
      else if (key === 'lang') f.lang = value
      else if (key === 'domain') f.domain = value
      else if (key === 'since') f.since = value
      else if (key === 'until') f.until = value
      continue
    }
    if (token.length > 1 && token.startsWith('-')) exclude.push(token.slice(1))
    else if (token.length > 1 && token.startsWith('#')) tags.push(token.slice(1))
    else words.push(token)
  }
  f.words = words.join(' ')
  f.phrase = phrases.join(' ')
  f.exclude = exclude.join(' ')
  f.tags = tags.join(' ')
  return f
}
