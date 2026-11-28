import { describe, expect, it } from 'vitest'
import {
  checkScheduleTime,
  formatScheduleDate,
  dueScheduled,
  MAX_SCHEDULED,
  parseLocalDateTime,
  parseScheduled,
  SCHEDULE_STORAGE_KEY,
  ScheduleQueue,
  toLocalDateTime,
} from '@/lib/schedule'
import type { ScheduledPost } from '@/lib/schedule'

const DID = 'did:plc:z72i7hdynmk6r22z27h6tvur'
const NOW = new Date('2026-11-28T09:00:00Z')

function memoryStorage() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data }
}

const post = (at: string, extra: Partial<ScheduledPost> = {}) => ({
  did: DID,
  text: 'こんにちは',
  langs: ['ja'],
  interaction: { reply: 'everyone' as const, rules: [], disableQuotes: false },
  scheduledAt: at,
  ...extra,
})

describe('予約の日時', () => {
  it('1 分以上先・1 年以内だけを受け付ける', () => {
    expect(checkScheduleTime(new Date(NOW.getTime() + 2 * 60_000), NOW)).toBe(null)
    expect(checkScheduleTime(new Date(NOW.getTime() + 30_000), NOW)).toBe('past')
    expect(checkScheduleTime(new Date(NOW.getTime() - 60_000), NOW)).toBe('past')
    expect(checkScheduleTime(new Date(NOW.getTime() + 400 * 86_400_000), NOW)).toBe('tooFar')
    expect(checkScheduleTime(new Date(NaN), NOW)).toBe('invalid')
  })
  it('datetime-local の値と相互に変換する (端末の時刻)', () => {
    const d = parseLocalDateTime('2026-12-01T08:05')
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 1, 8, 5])
    expect(toLocalDateTime(d)).toBe('2026-12-01T08:05')
    expect(Number.isNaN(parseLocalDateTime('').getTime())).toBe(true)
    expect(Number.isNaN(parseLocalDateTime('2026-12-01').getTime())).toBe(true)
  })
  it('日時は相対表示ではなく日付と時刻で表示する', () => {
    expect(formatScheduleDate('2026-12-01T08:05:00Z', 'en')).toMatch(/Dec 1, 2026/)
    expect(formatScheduleDate('2026-12-01T08:05:00Z', 'ja')).toMatch(/2026\/12\/01/)
    expect(formatScheduleDate('broken', 'ja')).toBe('')
  })
})

describe('保存された予約の読み込み', () => {
  it('壊れた値・不正な項目は捨てる', () => {
    expect(parseScheduled(null)).toEqual([])
    expect(parseScheduled('{')).toEqual([])
    expect(parseScheduled('{"a":1}')).toEqual([])
    const list = parseScheduled(
      JSON.stringify([
        { id: 'a', ...post('2026-11-28T10:00:00.000Z'), langs: ['ja', 1, 'en', 'fr', 'de'] },
        { id: 'b', ...post('not a date') },
        { id: 'c', ...post('2026-11-28T10:00:00.000Z'), did: 'alice' },
        { id: 'd', ...post('2026-11-28T10:00:00.000Z'), interaction: { reply: 'all' } },
        { id: 'e', ...post('2026-11-28T10:00:00.000Z'), interaction: { reply: 'custom', rules: ['mention', 'evil'] } },
        null,
      ]),
    )
    expect(list.map((p) => p.id)).toEqual(['a', 'e'])
    expect(list[0].langs).toEqual(['ja', 'en', 'fr'])
    expect(list[1].interaction).toEqual({ reply: 'custom', rules: ['mention'], disableQuotes: false })
  })
})

describe('ScheduleQueue', () => {
  it('追加・一覧 (時刻順・アカウントごと)・取り消し', () => {
    const storage = memoryStorage()
    const q = new ScheduleQueue(storage)
    const late = q.add(post('2026-11-28T12:00:00.000Z'), NOW)
    const early = q.add(post('2026-11-28T10:00:00.000Z'), NOW)
    q.add(post('2026-11-28T11:00:00.000Z', { did: 'did:plc:other' }), NOW)
    expect(q.list(DID).map((p) => p.id)).toEqual([early.id, late.id])
    expect(q.list().length).toBe(3)
    expect(storage.data.has(SCHEDULE_STORAGE_KEY)).toBe(true)
    q.remove(early.id)
    expect(q.list(DID).map((p) => p.id)).toEqual([late.id])
  })

  it('時刻になったものだけを取り出し、取り出したら一覧から消える (二重に投稿しない)', () => {
    const q = new ScheduleQueue(memoryStorage())
    const due = q.add(post('2026-11-28T08:59:00.000Z'), NOW)
    q.add(post('2026-11-28T09:30:00.000Z'), NOW)
    expect(dueScheduled(q.list(), NOW).map((p) => p.id)).toEqual([due.id])
    expect(q.claim(due.id)?.id).toBe(due.id)
    expect(q.claim(due.id)).toBe(null)
    expect(q.list().length).toBe(1)
  })

  it('失敗したものは自動では再試行せず、もう一度を選ぶと戻る', () => {
    const q = new ScheduleQueue(memoryStorage())
    const item = q.add(post('2026-11-28T08:00:00.000Z'), NOW)
    q.fail(q.claim(item.id)!, 'network')
    expect(q.list()[0].error).toBe('network')
    expect(dueScheduled(q.list(), NOW)).toEqual([])
    expect(q.claim(item.id)).toBe(null)
    q.retry(item.id)
    expect(dueScheduled(q.list(), NOW).map((p) => p.id)).toEqual([item.id])
  })

  it(`${MAX_SCHEDULED} 件までしか予約できない`, () => {
    const q = new ScheduleQueue(memoryStorage())
    for (let i = 0; i < MAX_SCHEDULED; i++) q.add(post('2026-11-28T10:00:00.000Z'), NOW)
    expect(() => q.add(post('2026-11-28T10:00:00.000Z'), NOW)).toThrow()
  })
})
