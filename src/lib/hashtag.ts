import { paramString } from '@/lib/uri'

/**
 * ハッシュタグのメニュー (#249)。
 * 本文のハッシュタグを押すと「このタグの投稿を検索」「このタグで投稿」「タグをコピー」を出す。
 * 「このタグで投稿」は、投稿画面 (/post) を本文に #タグ を入れた状態で開く。
 * タグは履歴の state で渡す (クエリにすると外部のリンクからも本文を入れられ、設定の intentLinks をオフにしても効いてしまうため)。
 */

/** タグの上限 (app.bsky.richtext.facet#tag の maxGraphemes・maxLength) */
export const TAG_MAX_GRAPHEMES = 64
export const TAG_MAX_BYTES = 640

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter() : null

function graphemeLength(s: string): number {
  if (!segmenter) return Array.from(s).length
  return Array.from(segmenter.segment(s)).length
}

/**
 * タグの値を確かめて返す (先頭の # / ＃ は外す)。正しくなければ null。
 * facets は他人が自由に書けるため、空白・制御文字を含むもの、上限を超えるものは受け付けない。
 */
export function normalizeTag(raw: unknown): string | null {
  const value = paramString(raw).replace(/^[#＃]+/, '')
  if (!value) return null
  // 空白 (全角を含む)・制御文字・書式文字 (ゼロ幅・文字の向きを変える文字など。U+061C も含む) を含むタグは扱わない
  if (/[\s\p{Cc}\p{Cf}\u20e2]/u.test(value)) return null
  // 公式 SDK がタグと見なす形 (@atproto/api の TAG_REGEX と detectFacets)。
  // 先頭が異体字セレクタ (U+FE0F)、数字と記号だけ、末尾が記号のもの (SDK が末尾の記号を外し、別のタグになる) は扱わない
  if (value.startsWith('\ufe0f')) return null
  if (!/[^\d\p{P}]/u.test(value)) return null
  if (/\p{P}$/u.test(value)) return null
  if (new TextEncoder().encode(value).length > TAG_MAX_BYTES) return null
  if (graphemeLength(value) > TAG_MAX_GRAPHEMES) return null
  return value
}

/** 表示・コピー用の「#タグ」 */
export function tagText(tag: string): string {
  return `#${tag}`
}

/** 「このタグで投稿」で、投稿画面へタグを渡す履歴の state のキー */
export const COMPOSE_TAG_STATE = 'redoceanComposeTag'

/** 投稿画面の履歴の state から、本文に入れる文字列を作る。タグがない・正しくなければ空文字 */
export function composeTagText(state: unknown): string {
  if (!state || typeof state !== 'object') return ''
  const raw = (state as Record<string, unknown>)[COMPOSE_TAG_STATE]
  const tag = typeof raw === 'string' ? normalizeTag(raw) : null
  return tag ? `${tagText(tag)} ` : ''
}

/**
 * 本文に見えている文字 (#cats) と facet のタグが同じときだけ、メニューに使うタグを返す。
 * facet は表示の範囲とタグを別々に書けるため、見えていないタグで投稿・コピーしないようにする
 */
export function menuTagOf(displayText: string, tag: string): string | null {
  const t = normalizeTag(tag)
  if (!t || !/^[#＃]/.test(displayText)) return null
  return normalizeTag(displayText) === t ? t : null
}
