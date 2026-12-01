/**
 * 複数アカウントの通知をまとめて見る (#103)。
 * アカウントごとに listNotifications のページを読み、新しい順に 1 本の一覧へまとめる。
 * まだ読んでいないページに、より新しい通知が残っているかもしれないアカウントがある間は、
 * それより古い通知を出さない (順番が前後しないように)。
 */

export interface SourcePage<T> {
  items: T[]
  cursor?: string
}

export interface MergeSource<T> {
  /** アカウントの DID */
  id: string
  fetch: (cursor?: string) => Promise<SourcePage<T>>
}

interface SourceState<T> {
  id: string
  cursor?: string
  started: boolean
  done: boolean
  error: unknown
  buffer: T[]
  /** これまでに読んだ中で最も古い時刻 (ミリ秒) */
  oldest: number | null
  fetch: (cursor?: string) => Promise<SourcePage<T>>
}

const timeValue = (iso: string) => {
  const v = Date.parse(iso)
  return Number.isNaN(v) ? 0 : v
}

export class NotificationMerger<T> {
  private readonly states: SourceState<T>[]

  constructor(
    sources: readonly MergeSource<T>[],
    private readonly timeOf: (item: T) => string,
    private readonly maxRounds = 5,
  ) {
    this.states = sources.map((s) => ({ id: s.id, started: false, done: false, error: null, buffer: [], oldest: null, fetch: s.fetch }))
  }

  /** まだ読める (取得に失敗しておらず、続きがある) アカウント */
  private active() {
    return this.states.filter((s) => !s.done && !s.error)
  }

  /** すべて読み終えた (失敗したアカウントは除く) */
  get done(): boolean {
    return this.states.every((s) => (s.done || s.error) && s.buffer.length === 0)
  }

  /** 取得に失敗したアカウント */
  get failed(): { id: string; error: unknown }[] {
    return this.states.filter((s) => s.error).map((s) => ({ id: s.id, error: s.error }))
  }

  private async fill(s: SourceState<T>) {
    try {
      const page = await s.fetch(s.cursor)
      s.started = true
      s.buffer.push(...page.items)
      for (const item of page.items) {
        const v = timeValue(this.timeOf(item))
        if (s.oldest === null || v < s.oldest) s.oldest = v
      }
      s.cursor = page.cursor
      s.done = !page.cursor || page.items.length === 0
    } catch (e) {
      // 1 つのアカウントの失敗で、ほかのアカウントの通知を止めない
      s.error = e
    }
  }

  /** 次に表示できる通知を、新しい順に返す (すべて読み終えたら空) */
  async loadMore(): Promise<T[]> {
    for (let round = 0; round < this.maxRounds; round++) {
      await Promise.all(
        this.active()
          .filter((s) => s.buffer.length === 0)
          .map((s) => this.fill(s)),
      )
      // 続きのあるアカウントのうち、読んだ範囲が最も新しいところまでしか出せない
      const limits = this.active()
        .map((s) => s.oldest)
        .filter((v): v is number => v !== null)
      const threshold = limits.length ? Math.max(...limits) : null
      const out: T[] = []
      for (const s of this.states) {
        const keep: T[] = []
        for (const item of s.buffer) {
          if (threshold === null || timeValue(this.timeOf(item)) >= threshold) out.push(item)
          else keep.push(item)
        }
        s.buffer = keep
      }
      out.sort((a, b) => timeValue(this.timeOf(b)) - timeValue(this.timeOf(a)))
      if (out.length || this.done) return out
    }
    return []
  }
}

/** アカウントごとの未読数の合計 (取得できなかったアカウントは数えない) */
export function totalUnread(counts: Readonly<Record<string, number | null | undefined>>): number {
  return Object.values(counts).reduce<number>((sum, n) => sum + (typeof n === 'number' && n > 0 ? n : 0), 0)
}

/** 時刻 (ISO 8601) の中で一番新しいもの (「すべて既読にする」で、読み込んだ通知までを既読にする)。なければ null */
export function latestIndexedAt(times: readonly string[]): string | null {
  let best: string | null = null
  let bestValue = -Infinity
  for (const t of times) {
    const v = Date.parse(t)
    if (Number.isNaN(v) || v <= bestValue) continue
    best = new Date(v).toISOString()
    bestValue = v
  }
  return best
}
