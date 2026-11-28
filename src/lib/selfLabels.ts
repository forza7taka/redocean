/**
 * 自己ラベル (投稿者が自分の投稿に付けたラベル) の取り出し (#78)。
 * - レコードの labels (com.atproto.label.defs#selfLabels)
 * - AppView が返す post.labels のうち、src が投稿者の DID のもの
 */
import { BUILTIN_LABEL_KEYS } from './moderation'

interface LabelLike {
  src?: unknown
  val?: unknown
  neg?: unknown
}

interface PostLike {
  author: { did: string }
  labels?: LabelLike[]
  record?: unknown
}

/** 1 つのラベルの値として扱う長さの上限 (lexicon の label.val は maxLength 128) */
const MAX_VAL = 128

function isVal(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= MAX_VAL
}

/** 自己ラベルの値 (重複なし・付けた順)。取り消し (neg) は除く */
export function selfLabelValues(post: PostLike | null | undefined): string[] {
  if (!post) return []
  const out: string[] = []
  const negated = new Set<string>()
  for (const l of post.labels ?? []) {
    if (l.src !== post.author.did || !isVal(l.val)) continue
    if (l.neg === true) negated.add(l.val)
    else out.push(l.val)
  }
  const record = post.record as { labels?: { $type?: unknown; values?: unknown } } | undefined
  const self = record?.labels
  if (self && self.$type === 'com.atproto.label.defs#selfLabels' && Array.isArray(self.values)) {
    for (const v of self.values as { val?: unknown }[]) if (isVal(v?.val)) out.push(v.val)
  }
  return [...new Set(out)].filter((v) => !negated.has(v))
}

/** 表示名の文言キー。知らない値は null (値をそのまま表示する) */
export function selfLabelKey(val: string): string | null {
  if (val === '!no-unauthenticated') return 'displayPlus.selfLabel.noUnauthenticated'
  return BUILTIN_LABEL_KEYS[val] ?? null
}
