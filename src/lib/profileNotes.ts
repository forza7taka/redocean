/**
 * プロフィールへの自分用メモ (#52)。
 * 非公開なので、この端末の設定 (localStorage) にだけ保存する。
 * 設定の同期レコード (公開データ) やファイルの書き出しには入れない。
 */

/** メモの最大文字数 */
export const MAX_NOTE_LENGTH = 1000

export type ProfileNotes = Record<string, Record<string, string>>

/** 前後の空白を除き、長すぎる分を切る */
export function normalizeNote(text: string): string {
  return [...text.trim()].slice(0, MAX_NOTE_LENGTH).join('').trim()
}

export function getNote(notes: ProfileNotes, owner: string | null, target: string | null | undefined): string {
  if (!owner || !target) return ''
  return notes[owner]?.[target] ?? ''
}

/** メモを書き換えた新しい一覧を返す (空ならメモを消す) */
export function withNote(notes: ProfileNotes, owner: string, target: string, text: string): ProfileNotes {
  const note = normalizeNote(text)
  const mine = { ...(notes[owner] ?? {}) }
  if (note) mine[target] = note
  else delete mine[target]
  const next = { ...notes }
  if (Object.keys(mine).length) next[owner] = mine
  else delete next[owner]
  return next
}
