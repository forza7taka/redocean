import { RichText } from '@atproto/api'

/**
 * 共有するスペース (#220・#221) に置く・から読むレコードの共通の検証。
 * 他の人が書いたデータを取り込むので、型・長さ・件数を確かめ、知らない項目は捨てる。
 * 文字列は画面に文字列として出すだけで、URL や HTML としては解釈しない。
 */

/** 本文の上限。app.bsky.feed.post の text に合わせる (300 書記素・3000 バイト) */
export const MAX_SPACE_TEXT_GRAPHEMES = 300
export const MAX_SPACE_TEXT_BYTES = 3000

const encoder = new TextEncoder()

/** 見た目の文字の数 (書記素。絵文字・結合文字も 1 文字)。上限の判定と画面のカウンターはこれでそろえる */
export function graphemeCount(text: string): number {
  return new RichText({ text }).graphemeLength
}

/** UTF-8 のバイト数 */
export function utf8Length(text: string): number {
  return encoder.encode(text).length
}

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/** 先頭から max 書記素までに切る (絵文字・結合文字の途中で切らない。Intl.Segmenter が無ければコードポイントで切る) */
export function cutGraphemes(text: string, max: number): string {
  if (graphemeCount(text) <= max) return text
  if (!segmenter) return [...text].slice(0, max).join('')
  let out = ''
  let n = 0
  for (const { segment } of segmenter.segment(text)) {
    if (n++ >= max) break
    out += segment
  }
  return out
}

/** 入力欄の長さの状態。上限を超えたときは、書記素とバイトのどちらで超えたかを返す (画面の文言と数をそろえる) */
export interface TextLength {
  graphemes: number
  bytes: number
  /** 'bytes' はバイトの上限だけを超えた (絵文字などを多く入れたとき) */
  over: 'graphemes' | 'bytes' | null
}

export function textLength(text: string, maxGraphemes = MAX_SPACE_TEXT_GRAPHEMES, maxBytes = MAX_SPACE_TEXT_BYTES): TextLength {
  const graphemes = graphemeCount(text)
  const bytes = utf8Length(text)
  return { graphemes, bytes, over: graphemes > maxGraphemes ? 'graphemes' : bytes > maxBytes ? 'bytes' : null }
}

export type TextProblem = 'empty' | 'tooLong'

/** 書く前の本文の確かめ (空・長すぎる) */
export function textProblem(text: string, maxGraphemes = MAX_SPACE_TEXT_GRAPHEMES, maxBytes = MAX_SPACE_TEXT_BYTES): TextProblem | null {
  // ゼロ幅文字・見えない空白だけの本文 (見えない投稿) も空として扱う
  if (!text.replace(/[\u200B-\u200F\u2060-\u2064\uFEFF\u180E\u00AD\u115F\u1160\u3164\uFFA0]|\u034F/g, '').trim()) return 'empty'
  if (encoder.encode(text).length > maxBytes || graphemeCount(text) > maxGraphemes) return 'tooLong'
  return null
}

/** 読んだ本文の確かめ (文字列で、空でなく、上限以内。上限を超えたものは捨てる) */
export function readText(value: unknown, maxGraphemes = MAX_SPACE_TEXT_GRAPHEMES, maxBytes = MAX_SPACE_TEXT_BYTES): string | null {
  if (typeof value !== 'string' || value.length > maxBytes) return null
  return textProblem(value, maxGraphemes, maxBytes) ? null : value
}

/** 任意の短い文字列 (メモ・説明など)。空は undefined、上限を超えたら null (レコードごと捨てる) */
export function readOptionalText(value: unknown, maxGraphemes: number, maxBytes: number): string | undefined | null {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || value.length > maxBytes) return null
  if (encoder.encode(value).length > maxBytes || graphemeCount(value) > maxGraphemes) return null
  return value.trim() ? value : undefined
}

/** record-key の形 (atproto の仕様) */
export function isRecordKey(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9._:~-]{1,512}$/.test(value) && value !== '.' && value !== '..'
}

/** DID の形 */
export function isDid(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 2048 && /^did:[a-z]+:[A-Za-z0-9._:%-]*[A-Za-z0-9._-]$/.test(value)
}

/** ISO 8601 の日時 (読めなければ null) */
export function readDate(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 64) return null
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return null
  // 未来すぎる日付は捨てる (新しい順の一覧の先頭に居座らないように。時計のずれを見込んで 1 日先まで)
  return time <= Date.now() + 24 * 60 * 60 * 1000 ? value : null
}

/** 投稿の言語 (app.bsky.feed.post の langs と同じく 3 つまで)。形の違うものは捨てる */
export function readLangs(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const langs = value
    .filter((v): v is string => typeof v === 'string' && v.length <= 32 && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/.test(v))
    .slice(0, 3)
  return langs.length ? langs : undefined
}

export function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

/** 新しい順 (createdAt の降順。同じなら rkey の降順) */
export function newestFirst<T extends { createdAt: string; rkey: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || (a.rkey < b.rkey ? 1 : a.rkey > b.rkey ? -1 : 0))
}

// ---- TID (レコードキー) ----

const S32 = '234567abcdefghijklmnopqrstuvwxyz'
let lastMicros = 0n
const clockId = BigInt(Math.floor(Math.random() * 1024))

/** 時刻順に並ぶレコードキー (TID、13 文字)。同じ端末の中では必ず増える */
export function newTid(now: number = Date.now()): string {
  let micros = BigInt(now) * 1000n
  if (micros <= lastMicros) micros = lastMicros + 1n
  lastMicros = micros
  let n = (micros << 10n) | clockId
  let out = ''
  for (let i = 0; i < 13; i++) {
    out = S32[Number(n & 31n)] + out
    n >>= 5n
  }
  return out
}

// ---- アカウントの切り替え ----

export interface LoadToken {
  seq: number
  did: string | null
}

/**
 * 読み込みの結果を、始めたときと同じアカウント・最後に始めた読み込みのときだけ使うための見張り。
 * アカウントを切り替えたあとに、前のアカウントの一覧を画面に出さない。
 */
export function createLoadGuard() {
  let seq = 0
  return {
    begin(did: string | null): LoadToken {
      return { seq: ++seq, did }
    },
    isCurrent(token: LoadToken, did: string | null): boolean {
      return token.seq === seq && token.did === did
    },
    /** 読み込み中のものを無効にする (アカウントを切り替えたとき) */
    invalidate() {
      seq++
    },
  }
}

/** プロフィールをまとめて読む (getProfiles は 25 件まで) */
export async function fetchProfilesByDid<P extends { did: string }>(
  fetchPage: (actors: string[]) => Promise<P[]>,
  dids: string[],
): Promise<Map<string, P>> {
  const out = new Map<string, P>()
  const unique = [...new Set(dids)]
  for (let i = 0; i < unique.length; i += 25) {
    try {
      for (const p of await fetchPage(unique.slice(i, i + 25))) out.set(p.did, p)
    } catch {
      // 読めなかった人は DID で表示する
    }
  }
  return out
}
