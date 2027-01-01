/**
 * 複数のタブで同じ設定を保存するときに、ほかのタブの変更を消さないための保存先 (#213)。
 *
 * 保存はいつも設定の全体で行われるので、そのまま書くと、ほかのタブが先に保存した変更を、このタブの古い内容で消してしまう。
 * そこで、書くときに保存済みの内容を読み直し、「このタブで前回から変えた所」だけを重ねる。
 * ほかのタブの変更は、このタブの画面にはすぐには出さない (投稿を書いている途中で設定が変わるのを避ける)。読み直すと出る。
 */

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 中身が同じか (キーの順番は問わない) */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]))
  if (!isRecord(a) || !isRecord(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
}

/** 項目ごとに重ねない一覧 (投稿の言語は 3 つまでで、順番にも意味がある) */
const WHOLE_LISTS: readonly string[] = ['postLangs']

/** 一覧の項目を見分けるもの (弱いミュートの相手は did、デッキの列は id、ほかは中身そのもの) */
function identity(v: unknown): string {
  if (isRecord(v)) {
    if (typeof v.did === 'string') return `did:${v.did}`
    if (typeof v.id === 'string') return `id:${v.id}`
  }
  return JSON.stringify(v) ?? ''
}

/** 一覧: 両方が足したものは残し、どちらかが消したものは消す。並びはこのタブに合わせ、ほかのタブで足したものは後ろに置く */
function mergeList(base: unknown[], mine: unknown[], theirs: unknown[]): unknown[] {
  const baseById = new Map(base.map((v) => [identity(v), v]))
  const theirsById = new Map(theirs.map((v) => [identity(v), v]))
  const mineIds = new Set(mine.map(identity))
  const merged: unknown[] = []
  for (const v of mine) {
    const id = identity(v)
    if (!baseById.has(id)) merged.push(v)
    // ほかのタブで消した項目は、このタブで中身を変えていても消えたままにする (消したはずの相手が戻らないように)
    else if (theirsById.has(id)) merged.push(merge3(baseById.get(id), v, theirsById.get(id)))
  }
  return [...merged, ...theirs.filter((v) => !baseById.has(identity(v)) && !mineIds.has(identity(v)))]
}

/**
 * 3 つを突き合わせる。base: このタブが前回読んだ・書いた内容、mine: このタブの今の内容、theirs: 保存済みの内容。
 * 同じ所を両方で変えていたら、このタブ (あとから変えたほう) を採る。
 */
export function merge3(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(base, mine)) return theirs
  if (same(base, theirs)) return mine
  if (Array.isArray(mine) && Array.isArray(theirs)) return mergeList(Array.isArray(base) ? base : [], mine, theirs)
  if (!isRecord(mine) || !isRecord(theirs)) return mine
  const before = isRecord(base) ? base : {}
  const merged: [string, unknown][] = []
  // 保存済みの並びを先にする (知らない項目もそのまま残る。新しい版のタブが足した項目を消さないため)
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    if (key === '__proto__') continue
    const has = { base: Object.hasOwn(before, key), mine: Object.hasOwn(mine, key), theirs: Object.hasOwn(theirs, key) }
    if (has.mine && has.theirs) {
      // まとめて 1 つの値として扱う一覧 (順番と件数に意味がある) は、変えたほうをそのまま採る
      const whole = WHOLE_LISTS.includes(key) && !same(before[key], mine[key])
      merged.push([key, whole ? mine[key] : merge3(has.base ? before[key] : undefined, mine[key], theirs[key])])
      continue
    }
    const rest = has.mine ? mine[key] : theirs[key]
    // 前にあった一覧・まとまりを片方が消した: 空にしたのと同じに扱い、残ったほうが足した分だけを残す
    // (自分用メモは、最後の 1 件を消すとアカウントのキーごと消える)
    // 期限付きミュート・ブロックの予定 1 件は、項目が欠けると働かないので、分けずに下で丸ごと扱う
    const single = isRecord(rest) && typeof rest.until === 'string'
    if (has.base && !single && (Array.isArray(rest) || isRecord(rest))) {
      const empty = Array.isArray(rest) ? [] : {}
      const left = merge3(before[key], has.mine ? rest : empty, has.mine ? empty : rest)
      if (Object.keys(left as object).length) merged.push([key, left])
      continue
    }
    // 片方にしかない: 前になければ足されたもの。前にあれば消されたものなので、残ったほうが中身を変えていたときだけ残す
    if (!has.base || !same(before[key], rest)) merged.push([key, rest])
  }
  return Object.fromEntries(merged)
}

function parse(raw: string | null): Record<string, unknown> | null {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

/** full にあって saved にない項目 (まとまりの中も見る)。なければ undefined */
function missingFrom(saved: unknown, full: unknown): Record<string, unknown> | undefined {
  if (!isRecord(full)) return undefined
  const found: [string, unknown][] = []
  for (const [key, value] of Object.entries(full)) {
    if (!isRecord(saved) || !Object.hasOwn(saved, key)) found.push([key, value])
    else {
      const inner = missingFrom(saved[key], value)
      if (inner && isRecord(saved[key])) found.push([key, inner])
    }
  }
  return found.length ? Object.fromEntries(found) : undefined
}

/** saved にない項目だけを defaults で埋める */
function fill(saved: Record<string, unknown>, defaults: Record<string, unknown>): Record<string, unknown> {
  const filled = { ...saved }
  for (const [key, value] of Object.entries(defaults)) {
    const current = filled[key]
    if (!Object.hasOwn(filled, key)) filled[key] = value
    else if (isRecord(current) && isRecord(value)) filled[key] = fill(current, value)
  }
  return filled
}

export interface MergingStorage extends Pick<Storage, 'getItem' | 'setItem'> {
  /** 読み込みが済んだあとの、初期値を含む全体を伝える (初期値を「このタブで変えた」と取り違えないため) */
  loaded: (state: unknown) => void
}

/** pinia-plugin-persistedstate の storage に渡し、afterHydrate で loaded を呼ぶ。1 つのキーだけに使う */
export function createMergingStorage(backend: Pick<Storage, 'getItem' | 'setItem'>): MergingStorage {
  /** このタブが最後に読んだ、または書こうとした内容 (ほかのタブの分は含まない) */
  let base: Record<string, unknown> = {}
  /** 読んだときに保存になかった項目の初期値 */
  let defaults: Record<string, unknown> = {}
  return {
    getItem(key) {
      const raw = backend.getItem(key)
      base = parse(raw) ?? {}
      defaults = {}
      return raw
    },
    loaded(state) {
      const full = parse(JSON.stringify(state)) ?? {}
      defaults = missingFrom(base, full) ?? {}
      // 読んだ内容も残す (state に持たない項目は、次に保存するときに消える)
      base = { ...base, ...full }
    },
    setItem(key, value) {
      const mine = parse(value)
      const theirs = parse(backend.getItem(key))
      backend.setItem(key, mine && theirs ? JSON.stringify(merge3(base, mine, fill(theirs, defaults))) : value)
      // 書けなかったとき (容量不足などの例外) は base を進めず、次に書くときにもう一度重ねる
      base = mine ?? {}
    },
  }
}
