/**
 * 本文中のコード (``` で囲んだブロックと ` で囲んだインラインコード) を見つける。
 *
 * 本文は facets (リンク・メンション・タグ) で区切られた断片として渡す。
 * facets を壊さないよう、facets を含む範囲はコードとして扱わない (控えめに判定する)。
 */

/** 本文の断片。plain は facets の付いていない普通の文字列 */
export interface TextPiece {
  text: string
  plain: boolean
}

export type CodeOutput =
  /** 元の断片をそのまま表示する (facets の付いた断片) */
  | { kind: 'piece'; index: number }
  | { kind: 'text'; text: string }
  | { kind: 'inline'; text: string }
  | { kind: 'block'; code: string; lang: string }

export interface FencedBlock {
  /** 本文全体での位置 (UTF-16)。start は最初の ``` 、end は閉じの ``` の直後 */
  start: number
  end: number
  code: string
  lang: string
}

/** 長すぎるコードはハイライトしない (表示はする) */
export const MAX_HIGHLIGHT_LENGTH = 5000

// ```lang\n ... ``` または ``` ... ``` (言語名は改行が続くときだけ読む)
const FENCE = /```(?:([\w+#.-]{1,20})[ \t]*\n|[ \t]*\n?)([\s\S]*?)\n?```/g
const INLINE = /`([^`\n]+)`/g

/** ``` で囲んだブロックを探す (中身が空のものは除く) */
export function findFencedBlocks(text: string): FencedBlock[] {
  const out: FencedBlock[] = []
  for (const m of text.matchAll(FENCE)) {
    const code = m[2] ?? ''
    if (!code.trim()) continue
    out.push({ start: m.index, end: m.index + m[0].length, code, lang: (m[1] ?? '').toLowerCase() })
  }
  return out
}

/** ` で囲んだインラインコードで文字列を分ける */
export function splitInlineCode(text: string): CodeOutput[] {
  const out: CodeOutput[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) })
    out.push({ kind: 'inline', text: m[1] ?? '' })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

/**
 * 断片の並びを、コードを含む表示用の並びにする。
 * - ブロックは facets の付いた断片と重ならないものだけを使う
 * - インラインコードは facets の付いていない断片の中だけで探す
 */
export function splitCode(pieces: TextPiece[]): CodeOutput[] {
  const full = pieces.map((p) => p.text).join('')
  const ranges: { start: number; end: number }[] = []
  let pos = 0
  for (const p of pieces) {
    ranges.push({ start: pos, end: pos + p.text.length })
    pos += p.text.length
  }
  const blocks = findFencedBlocks(full).filter((b) =>
    pieces.every((p, i) => p.plain || ranges[i]!.end <= b.start || ranges[i]!.start >= b.end),
  )

  const out: CodeOutput[] = []
  const pushText = (text: string) => {
    if (text) out.push(...splitInlineCode(text))
  }
  pieces.forEach((p, i) => {
    const { start, end } = ranges[i]!
    if (!p.plain) {
      out.push({ kind: 'piece', index: i })
      return
    }
    let cur = start
    for (const b of blocks) {
      if (b.end <= cur || b.start >= end) continue
      if (b.start > cur) pushText(full.slice(cur, b.start).replace(/\n$/, ''))
      if (b.start >= start) out.push({ kind: 'block', code: b.code, lang: b.lang })
      cur = Math.min(b.end, end)
      // ブロックの直後の改行は、ブロック自体が改行になるので除く
      if (cur === b.end && full[cur] === '\n' && cur < end) cur += 1
    }
    if (cur < end) pushText(full.slice(cur, end))
  })
  return out
}

/** 本文にコードらしい記号があるか (なければ分割しない) */
export function mayContainCode(text: string): boolean {
  return text.includes('`')
}
