import { describe, expect, it } from 'vitest'
import { formatDate, formatCount } from '@/lib/format'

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

describe('formatCount', () => {
  it('大きな数を短縮表記する', () => {
    expect(formatCount(35890000, 'ja')).toBe('3589万')
    expect(formatCount(undefined, 'en')).toBe('0')
  })
})
