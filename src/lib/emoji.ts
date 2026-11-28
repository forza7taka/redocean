// 「:」で開く絵文字の入力補助 (#73): 入力中の「:検索語」の検出・絵文字の検索・置き換え
// 絵文字のデータは emojibase-data (日本語の名前・タグ + GitHub のショートコード)。
// 大きいので、最初に「:」を入力したときに動的 import で読み込む (メインのバンドルには入れない)

/** 候補の最大件数 */
export const EMOJI_SUGGEST_LIMIT = 8
/** 検索語の最大文字数 (これより長いものは入力補助の対象にしない) */
export const MAX_EMOJI_QUERY = 32

/** 入力中の「:検索語」 */
export interface EmojiTrigger {
  /** 「:」の位置 */
  start: number
  /** 検索語の終わり (カーソルの位置) */
  end: number
  /** 「:」のあとの文字 (空のこともある) */
  query: string
}

/**
 * カーソルの直前にある「:検索語」を探す。
 * - 「:」は行頭か空白の直後のときだけ (URL の「https:」や時刻の「12:30」では開かない)
 * - 全角の「：」も使える (日本語入力のまま打てるように)
 * - 検索語に空白・「:」は含めない (「:smile:」のように閉じたあとは開かない)
 */
export function findEmojiTrigger(text: string, caret: number): EmojiTrigger | null {
  if (caret < 0 || caret > text.length) return null
  const before = text.slice(0, caret)
  const m = /(?:^|\s)([:：])([^\s:：]*)$/u.exec(before)
  if (!m) return null
  const query = m[2]
  if ([...query].length > MAX_EMOJI_QUERY) return null
  return { start: caret - query.length - m[1].length, end: caret, query }
}

/** 「:検索語」を絵文字に置き換えた本文と、置き換え後のカーソル位置 */
export function replaceEmojiTrigger(text: string, trigger: Pick<EmojiTrigger, 'start' | 'end'>, emoji: string) {
  return {
    text: text.slice(0, trigger.start) + emoji + text.slice(trigger.end),
    caret: trigger.start + emoji.length,
  }
}

/** 検索用の正規化: 全角英数を半角に、英字を小文字に、カタカナをひらがなにする */
export function normalizeEmojiQuery(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
}

/**
 * ひらがなの読みから漢字の名前を引くための表 (emojibase の日本語の名前は漢字が多く、
 * 日本語入力で確定前のひらがなのまま打つと見つからないため、よく使うものだけ補う)
 */
const READINGS: Record<string, string[]> = {
  わら: ['笑'],
  えがお: ['笑顔'],
  なき: ['泣'],
  なく: ['泣'],
  なみだ: ['涙'],
  かお: ['顔'],
  め: ['目'],
  て: ['手'],
  ねこ: ['猫'],
  いぬ: ['犬'],
  とり: ['鳥'],
  さかな: ['魚'],
  うし: ['牛'],
  うま: ['馬'],
  ほし: ['星'],
  はな: ['花'],
  さくら: ['桜'],
  ひ: ['火'],
  みず: ['水'],
  ゆき: ['雪'],
  あめ: ['雨', '飴'],
  くも: ['雲'],
  たいよう: ['太陽'],
  つき: ['月'],
  ゆび: ['指'],
  はくしゅ: ['拍手'],
  おこ: ['怒'],
  いかり: ['怒'],
  おどろ: ['驚'],
  あせ: ['汗'],
  ねむ: ['眠'],
  あい: ['愛'],
  こい: ['恋'],
  ちゅうい: ['注意'],
  きけん: ['危険'],
  ばくはつ: ['爆発'],
  でんわ: ['電話'],
  ほん: ['本'],
  おんがく: ['音楽'],
  くるま: ['車'],
  でんしゃ: ['電車'],
  ひこうき: ['飛行機'],
  いえ: ['家'],
  にく: ['肉'],
  さけ: ['酒'],
  ちゃ: ['茶'],
  ごはん: ['ご飯'],
  おにぎり: ['おにぎり'],
  ぷれぜんと: ['プレゼント'],
  けーき: ['ケーキ'],
  おめでとう: ['お祝い', 'クラッカー'],
  いわい: ['祝'],
  ひかり: ['光', 'きらきら'],
  かみなり: ['雷'],
  ちきゅう: ['地球'],
  ゆうれい: ['幽霊'],
  あくま: ['悪魔'],
  てんし: ['天使'],
  がいこつ: ['骸骨'],
  きす: ['キス'],
  おっけー: ['ok', 'オーケー'],
}

/** 検索する語: 入力そのものと、読みから引いた漢字 */
function queryTerms(q: string): string[] {
  const terms = [q]
  for (const [reading, words] of Object.entries(READINGS)) {
    // 打ちかけ (「わ」) でも、読みの後ろに送りがながある (「わらい」) ときでも引く
    if (reading.startsWith(q) || (q.startsWith(reading) && reading.length >= 2)) {
      for (const w of words) terms.push(normalizeEmojiQuery(w))
    }
  }
  return [...new Set(terms)]
}

/** emojibase-data の compact 形式のうち使う項目 */
export interface CompactEmojiData {
  hexcode: string
  label: string
  unicode: string
  group?: number
  order?: number
  tags?: string[]
}
/** emojibase-data のショートコード (hexcode → 名前 1 つまたは複数) */
export type ShortcodeData = Record<string, string | string[]>

export interface EmojiEntry {
  emoji: string
  /** 日本語の名前 (表示用) */
  label: string
  /** GitHub のショートコード (例: smile) */
  shortcodes: string[]
  /** 検索用 (正規化済み) */
  searchLabel: string
  searchTags: string[]
  order: number
}

/** 肌の色などの部品 (group 2) と、グループのないもの (地域指標の文字など) は候補に出さない */
const COMPONENT_GROUP = 2

export function buildEmojiIndex(data: CompactEmojiData[], shortcodes: ShortcodeData): EmojiEntry[] {
  const entries: EmojiEntry[] = []
  for (const e of data) {
    if (e.group === undefined || e.group === COMPONENT_GROUP || !e.unicode) continue
    const sc = shortcodes[e.hexcode]
    entries.push({
      emoji: e.unicode,
      label: e.label,
      shortcodes: sc === undefined ? [] : Array.isArray(sc) ? sc : [sc],
      searchLabel: normalizeEmojiQuery(e.label),
      searchTags: (e.tags ?? []).map(normalizeEmojiQuery),
      order: e.order ?? Number.MAX_SAFE_INTEGER,
    })
  }
  return entries
}

/** 一致の度合い (小さいほど上に出す) と、一致した語の長さ (同じ度合いなら短いほうを上に)。一致しなければ null */
function score(entry: EmojiEntry, q: string, terms: string[]): [number, number] | null {
  let best: [number, number] | null = null
  const take = (s: number, matched: string) => {
    const len = [...matched].length
    if (best === null || s < best[0] || (s === best[0] && len < best[1])) best = [s, len]
  }
  for (const sc of entry.shortcodes) {
    if (sc === q) take(0, sc)
    else if (sc.startsWith(q)) take(1, sc)
    else if (sc.includes(`_${q}`)) take(3, sc)
    else if (q.length >= 3 && sc.includes(q)) take(6, sc)
  }
  const label = entry.searchLabel
  for (const term of terms) {
    if (label === term) take(1, label)
    else if (label.startsWith(term)) take(2, label)
    else if (entry.searchTags.includes(term)) take(2, label)
    else if (entry.searchTags.some((t) => t.startsWith(term))) take(4, label)
    else if (label.includes(term)) take(5, label)
    else if (term.length >= 2 && entry.searchTags.some((t) => t.includes(term))) take(7, label)
  }
  return best
}

/** ショートコード (英語) と日本語の名前・タグで絵文字を探す */
export function searchEmoji(index: EmojiEntry[], query: string, limit = EMOJI_SUGGEST_LIMIT): EmojiEntry[] {
  const q = normalizeEmojiQuery(query.trim())
  if (!q) return []
  const terms = queryTerms(q)
  const hits: { entry: EmojiEntry; score: [number, number] }[] = []
  for (const entry of index) {
    const s = score(entry, q, terms)
    if (s !== null) hits.push({ entry, score: s })
  }
  hits.sort((a, b) => a.score[0] - b.score[0] || a.score[1] - b.score[1] || a.entry.order - b.entry.order)
  return hits.slice(0, limit).map((h) => h.entry)
}

let indexPromise: Promise<EmojiEntry[]> | null = null

/** 絵文字のデータを読み込む (1 回だけ。失敗したら次回また読み込む) */
export function loadEmojiIndex(): Promise<EmojiEntry[]> {
  indexPromise ??= Promise.all([import('emojibase-data/ja/compact.json'), import('emojibase-data/en/shortcodes/github.json')])
    .then(([data, github]) => buildEmojiIndex(data.default as CompactEmojiData[], github.default as ShortcodeData))
    .catch((e: unknown) => {
      indexPromise = null
      throw e
    })
  return indexPromise
}
