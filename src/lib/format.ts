type DateInput = string | number | Date | null | undefined

function toDate(value: DateInput): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 投稿日時の表示 (1 週間以内は相対表示、それ以前は日付) */
export function formatDate(value: DateInput, locale: string): string {
  const date = toDate(value)
  if (!date) return ''
  const diff = (Date.now() - date.getTime()) / 1000
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  if (diff < 60) return rtf.format(-Math.max(0, Math.floor(diff)), 'second')
  if (diff < 3600) return rtf.format(-Math.floor(diff / 60), 'minute')
  if (diff < 86400) return rtf.format(-Math.floor(diff / 3600), 'hour')
  if (diff < 7 * 86400) return rtf.format(-Math.floor(diff / 86400), 'day')
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return new Intl.DateTimeFormat(locale, sameYear ? { month: 'short', day: 'numeric' } : { dateStyle: 'medium' }).format(date)
}

/** ツールチップ等で使う完全な日時表記 */
export function formatFullDate(value: DateInput, locale: string): string {
  const date = toDate(value)
  if (!date) return ''
  return new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'medium' }).format(date)
}

export function formatCount(value: number | null | undefined, locale: string): string {
  return new Intl.NumberFormat(locale, { notation: 'compact' }).format(value ?? 0)
}
