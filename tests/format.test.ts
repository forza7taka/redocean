import { describe, expect, it } from 'vitest'
import { formatDate, formatCount, formatJoinedMonth } from '@/lib/format'

describe('formatDate', () => {
  it('直近は相対表示にする', () => {
    expect(formatDate(new Date(Date.now() - 5 * 60_000).toISOString(), 'ja')).toBe('5 分前')
    expect(formatDate(new Date(Date.now() - 3 * 86_400_000).toISOString(), 'en')).toBe('3 days ago')
  })
  it('不正な値は空文字', () => {
    expect(formatDate('', 'ja')).toBe('')
    expect(formatDate('invalid', 'ja')).toBe('')
  })
})

describe('formatJoinedMonth (#102)', () => {
  const now = Date.UTC(2026, 10, 28)
  it('年と月を表示言語の書き方で返す', () => {
    expect(formatJoinedMonth('2023-04-15T04:53:57.057Z', 'ja', now)).toBe('2023年4月')
    expect(formatJoinedMonth('2023-04-15T04:53:57.057Z', 'en', now)).toBe('April 2023')
    expect(formatJoinedMonth('2023-04-15T04:53:57.057Z', 'ko', now)).toBe('2023년 4월')
  })
  it('値がない・不正・極端に古い・未来の日時は空文字', () => {
    expect(formatJoinedMonth(undefined, 'ja', now)).toBe('')
    expect(formatJoinedMonth('invalid', 'ja', now)).toBe('')
    expect(formatJoinedMonth('0001-01-01T00:00:00.000Z', 'ja', now)).toBe('')
    expect(formatJoinedMonth('2027-01-01T00:00:00.000Z', 'ja', now)).toBe('')
  })
})

describe('formatCount', () => {
  it('大きな数を短縮表記する', () => {
    expect(formatCount(35890000, 'ja')).toBe('3589万')
    expect(formatCount(undefined, 'en')).toBe('0')
  })
})
