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

// ---- アカウントの自己ラベル (#105) ----
// app.bsky.actor.profile の labels (com.atproto.label.defs#selfLabels) で、自分のアカウントを成人向けと申告する。
// redocean が編集するのは成人向けの値 (sexual / nudity / porn) と graphic-media だけで、
// それ以外の値 (!no-unauthenticated など) はそのまま残す。

const SELF_LABELS_TYPE = 'com.atproto.label.defs#selfLabels'
/** 成人向けの値 (弱い順)。1 つだけ選ぶ */
export const ADULT_SELF_LABELS = ['sexual', 'nudity', 'porn'] as const
export type AdultSelfLabel = (typeof ADULT_SELF_LABELS)[number]
export const GRAPHIC_SELF_LABEL = 'graphic-media'
/** selfLabels.values の上限 (lexicon: maxLength 10) */
export const MAX_SELF_LABELS = 10

export interface AccountSelfLabels {
  /** 成人向けの申告 (なしは null) */
  adult: AdultSelfLabel | null
  /** 刺激の強いメディア (暴力・流血など) */
  graphic: boolean
}

const MANAGED = new Set<string>([...ADULT_SELF_LABELS, GRAPHIC_SELF_LABEL])

/** レコードの labels から値を取り出す (selfLabels 以外・不正な値は無視) */
function recordLabelValues(labels: unknown): string[] {
  const l = labels as { $type?: unknown; values?: unknown } | null | undefined
  if (!l || l.$type !== SELF_LABELS_TYPE || !Array.isArray(l.values)) return []
  return (l.values as { val?: unknown }[]).flatMap((v) => (isVal(v?.val) ? [v.val] : []))
}

/** プロフィールのレコードの labels から、現在の申告を読む (成人向けが複数あれば最も強いもの) */
export function readAccountSelfLabels(labels: unknown): AccountSelfLabels {
  const values = new Set(recordLabelValues(labels))
  const adult = [...ADULT_SELF_LABELS].reverse().find((v) => values.has(v)) ?? null
  return { adult, graphic: values.has(GRAPHIC_SELF_LABEL) }
}

export function sameAccountSelfLabels(a: AccountSelfLabels, b: AccountSelfLabels): boolean {
  return a.adult === b.adult && a.graphic === b.graphic
}

/** 上限 (MAX_SELF_LABELS) を超えて、残すべき値 (! で始まる値) と選んだ値を入れられないとき */
export class SelfLabelsLimitError extends Error {
  constructor() {
    super(`Too many self-labels (max ${MAX_SELF_LABELS})`)
    this.name = 'SelfLabelsLimitError'
  }
}

/**
 * 申告を反映した labels を作る。redocean が扱わない値は残す。
 * 値がなくなったときは undefined (labels を消す)。
 * 上限を超えるときは、! で始まる値 (!no-unauthenticated など、閲覧の制限に関わる値) を優先して残し、
 * それでも入りきらなければ SelfLabelsLimitError を投げる (黙って消さない)。
 */
export function buildAccountSelfLabels(
  labels: unknown,
  choice: AccountSelfLabels,
): { $type: typeof SELF_LABELS_TYPE; values: { val: string }[] } | undefined {
  const chosen = [...(choice.adult ? [choice.adult] : []), ...(choice.graphic ? [GRAPHIC_SELF_LABEL] : [])]
  const others = [...new Set(recordLabelValues(labels).filter((v) => !MANAGED.has(v)))]
  const important = others.filter((v) => v.startsWith('!'))
  const room = MAX_SELF_LABELS - chosen.length - important.length
  if (room < 0) throw new SelfLabelsLimitError()
  const kept = new Set([...important, ...others.filter((v) => !v.startsWith('!')).slice(0, room)])
  const values = [...others.filter((v) => kept.has(v)), ...chosen]
  return values.length ? { $type: SELF_LABELS_TYPE, values: values.map((val) => ({ val })) } : undefined
}

/** 表示名の文言キー。知らない値は null (値をそのまま表示する) */
export function selfLabelKey(val: string): string | null {
  if (val === '!no-unauthenticated') return 'displayPlus.selfLabel.noUnauthenticated'
  return BUILTIN_LABEL_KEYS[val] ?? null
}
