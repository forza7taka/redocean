/**
 * ドメインのミュート (#193): 特定のサイトへのリンクを含む投稿をフィードで隠す。
 * Bluesky に仕組みがないため、この端末にアカウントごとに保存する (設定の同期に含めない)。
 */
import { useSettingsStore } from '@/stores/settings'

/** 国別ドメインでよく使われる分類 (co.jp・com.au など)。これだけを登録すると国全体を隠してしまう */
const SECOND_LEVEL = new Set(['co', 'ac', 'go', 'or', 'ne', 'gr', 'ed', 'lg', 'ad', 'com', 'net', 'org', 'gov', 'edu', 'gob', 'mil'])

/** 1 アカウントで登録できるドメインの数 */
export const MAX_MUTED_DOMAINS = 200

/**
 * 入力をドメイン名にそろえる。URL を貼っても、ホスト名だけを取り出す。
 * 小文字・国際化ドメインは punycode にし、先頭の「www.」は外す (www の有無で同じサイトを別扱いしないため)。
 * ドメインとして使えない入力は null。
 */
export function normalizeDomain(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  // http(s) 以外の URL (mailto: など) は受け付けない。「example.com:8080」のようなポート番号は通す
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(raw) && !/^https?:\/\//i.test(raw)) return null
  let host: string
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname
  } catch {
    return null
  }
  host = host
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '')
  // IP アドレス・ラベルが 1 つだけのもの (localhost など) は対象にしない
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[')) return null
  if (host.length > 253 || !/^[a-z0-9.-]+$/.test(host)) return null
  if (host.split('.').some((l) => !l || l.length > 63 || l.startsWith('-') || l.endsWith('-'))) return null
  // co.jp・com.au のように、それだけでは特定のサイトにならない名前は受け付けない (国別の分類 + 2 文字の国コード)
  const labels = host.split('.')
  if (labels.length === 2 && labels[1]!.length === 2 && SECOND_LEVEL.has(labels[0]!)) return null
  return host
}

/** ホスト名がミュートしたドメイン (またはそのサブドメイン) か */
export function hostMatches(host: string, domains: readonly string[]): boolean {
  const h = host
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '')
  return domains.some((d) => h === d || h.endsWith(`.${d}`))
}

interface PostLike {
  record?: unknown
  embed?: unknown
}

function hostOf(uri: unknown): string | null {
  if (typeof uri !== 'string') return null
  try {
    const u = new URL(uri)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname : null
  } catch {
    return null
  }
}

/** 投稿に含まれるリンク先のホスト名 (本文のリンク・リンクカード。引用に添付したリンクカードも含む) */
export function linkHostsOf(post: PostLike): string[] {
  const hosts: string[] = []
  // 他人のレコードなので、形を確かめてから読む
  const record = post.record as { facets?: unknown } | undefined
  const facets = Array.isArray(record?.facets) ? (record.facets as { features?: unknown }[]) : []
  for (const facet of facets) {
    const features = Array.isArray(facet?.features) ? (facet.features as { $type?: string; uri?: unknown }[]) : []
    for (const f of features) {
      if (f.$type === 'app.bsky.richtext.facet#link') {
        const h = hostOf(f.uri)
        if (h) hosts.push(h)
      }
    }
  }
  let embed = post.embed as { $type?: string; external?: { uri?: unknown }; media?: unknown } | undefined
  if (embed?.$type === 'app.bsky.embed.recordWithMedia#view') embed = embed.media as typeof embed
  if (embed?.$type === 'app.bsky.embed.external#view') {
    const h = hostOf(embed.external?.uri)
    if (h) hosts.push(h)
  }
  return hosts
}

/** 投稿がミュートしたドメインへのリンクを含むか */
export function isDomainMuted(post: PostLike, domains: readonly string[]): boolean {
  if (!domains.length) return false
  return linkHostsOf(post).some((h) => hostMatches(h, domains))
}

/** アカウントのミュートしたドメイン */
export function mutedDomainsOf(accountDid: string | null): string[] {
  if (!accountDid) return []
  return useSettingsStore().mutedDomains[accountDid] ?? []
}

export type AddDomainResult = 'added' | 'invalid' | 'duplicate' | 'full'

/** ドメインを足す */
export function addMutedDomain(accountDid: string, input: string): AddDomainResult {
  const domain = normalizeDomain(input)
  if (!domain) return 'invalid'
  const settings = useSettingsStore()
  const list = settings.mutedDomains[accountDid] ?? []
  if (list.includes(domain)) return 'duplicate'
  if (list.length >= MAX_MUTED_DOMAINS) return 'full'
  settings.mutedDomains = { ...settings.mutedDomains, [accountDid]: [...list, domain].sort() }
  return 'added'
}

/** ドメインを外す */
export function removeMutedDomain(accountDid: string, domain: string) {
  const settings = useSettingsStore()
  const list = (settings.mutedDomains[accountDid] ?? []).filter((d) => d !== domain)
  settings.mutedDomains = { ...settings.mutedDomains, [accountDid]: list }
}
