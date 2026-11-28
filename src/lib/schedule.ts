import type { InteractionSettings, ReplyRule } from '@/lib/postGates'

/**
 * 予約投稿。
 * Bluesky には予約投稿の仕組みがないため、この端末 (localStorage) に保存し、
 * redocean のタブを開いている間に時刻が来たら投稿する。閉じている間は投稿されず、次に開いたときに投稿する。
 * 画像・動画は容量が大きく localStorage に入らないため、本文と設定だけを保存する。
 */
export const SCHEDULE_STORAGE_KEY = 'redocean-scheduled-posts'
/** 予約できる最も遠い日時 */
export const MAX_SCHEDULE_DAYS = 365
/** 予約できる件数 (localStorage の容量のため) */
export const MAX_SCHEDULED = 50

export interface ScheduledPost {
  id: string
  /** 投稿するアカウント */
  did: string
  text: string
  langs: string[]
  interaction: InteractionSettings
  /** 投稿する日時 (ISO 8601) */
  scheduledAt: string
  createdAt: string
  /** 投稿に失敗したときの理由 (失敗したものは自動では再試行しない) */
  error?: string
}

export type ScheduleProblem = 'past' | 'tooFar' | 'invalid' | 'full'

/** 予約の日時が正しいか (1 分以上先・1 年以内) */
export function checkScheduleTime(at: Date, now = new Date()): ScheduleProblem | null {
  const time = at.getTime()
  if (!Number.isFinite(time)) return 'invalid'
  if (time < now.getTime() + 60_000) return 'past'
  if (time > now.getTime() + MAX_SCHEDULE_DAYS * 86_400_000) return 'tooFar'
  return null
}

/** <input type="datetime-local"> の値 (端末の時刻) を Date にする */
export function parseLocalDateTime(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!m) return new Date(NaN)
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]))
}

/** Date を <input type="datetime-local"> の値にする */
export function toLocalDateTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 予約の日時の表示 (未来の日時なので、相対表示ではなく日付と時刻で示す) */
export function formatScheduleDate(value: string | Date, locale: string): string {
  const d = typeof value === 'string' ? new Date(value) : value
  if (!Number.isFinite(d.getTime())) return ''
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(d)
}

const REPLY_RULES: ReplyRule[] = ['mention', 'follower', 'following']

function parseInteraction(v: unknown): InteractionSettings | null {
  if (!v || typeof v !== 'object') return null
  const i = v as Partial<InteractionSettings>
  if (i.reply !== 'everyone' && i.reply !== 'nobody' && i.reply !== 'custom') return null
  return {
    reply: i.reply,
    rules: Array.isArray(i.rules) ? i.rules.filter((r): r is ReplyRule => REPLY_RULES.includes(r as ReplyRule)) : [],
    disableQuotes: i.disableQuotes === true,
  }
}

/** 保存された値を検証して取り出す (壊れたもの・知らない形式は捨てる) */
export function parseScheduled(raw: string | null): ScheduledPost[] {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  return data.flatMap((v): ScheduledPost[] => {
    if (!v || typeof v !== 'object') return []
    const p = v as Partial<ScheduledPost>
    const interaction = parseInteraction(p.interaction)
    if (
      typeof p.id !== 'string' ||
      typeof p.did !== 'string' ||
      !p.did.startsWith('did:') ||
      typeof p.text !== 'string' ||
      typeof p.scheduledAt !== 'string' ||
      !Number.isFinite(Date.parse(p.scheduledAt)) ||
      !interaction
    ) {
      return []
    }
    return [
      {
        id: p.id,
        did: p.did,
        text: p.text,
        langs: Array.isArray(p.langs) ? p.langs.filter((l): l is string => typeof l === 'string').slice(0, 3) : [],
        interaction,
        scheduledAt: p.scheduledAt,
        createdAt: typeof p.createdAt === 'string' ? p.createdAt : p.scheduledAt,
        error: typeof p.error === 'string' ? p.error : undefined,
      },
    ]
  })
}

/** 時刻の早い順 */
export function sortScheduled(list: ScheduledPost[]): ScheduledPost[] {
  return [...list].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
}

/** 投稿する時刻になったもの (失敗したものは除く) */
export function dueScheduled(list: ScheduledPost[], now = new Date()): ScheduledPost[] {
  return sortScheduled(list).filter((p) => !p.error && Date.parse(p.scheduledAt) <= now.getTime())
}

/** localStorage への読み書き (タブ間で共有するため、毎回読み直す) */
export class ScheduleQueue {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}

  list(did?: string | null): ScheduledPost[] {
    const all = sortScheduled(parseScheduled(this.storage.getItem(SCHEDULE_STORAGE_KEY)))
    return did === undefined ? all : all.filter((p) => p.did === did)
  }

  private write(list: ScheduledPost[]) {
    this.storage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(list))
  }

  add(post: Omit<ScheduledPost, 'id' | 'createdAt'>, now = new Date()): ScheduledPost {
    const list = this.list()
    if (list.length >= MAX_SCHEDULED) throw new Error('full')
    const item: ScheduledPost = {
      ...post,
      id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: now.toISOString(),
    }
    this.write([...list, item])
    return item
  }

  remove(id: string) {
    this.write(this.list().filter((p) => p.id !== id))
  }

  /**
   * 投稿する直前に取り出す (一覧から消す)。既に他のタブが取り出していれば null。
   * 投稿を先に消してから送るため、通信が切れても二重には投稿しない (失敗は fail で戻す)。
   */
  claim(id: string): ScheduledPost | null {
    const list = this.list()
    const item = list.find((p) => p.id === id && !p.error)
    if (!item) return null
    this.write(list.filter((p) => p.id !== id))
    return item
  }

  /** 失敗したものを理由つきで戻す */
  fail(item: ScheduledPost, error: string) {
    this.write([...this.list().filter((p) => p.id !== item.id), { ...item, error }])
  }

  /** 失敗したものを、もう一度予約に戻す (すぐに投稿される) */
  retry(id: string) {
    this.write(this.list().map((p) => (p.id === id ? { ...p, error: undefined } : p)))
  }
}
