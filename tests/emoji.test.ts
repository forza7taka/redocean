import { describe, expect, it } from 'vitest'
import data from 'emojibase-data/ja/compact.json'
import github from 'emojibase-data/en/shortcodes/github.json'
import {
  buildEmojiIndex,
  EMOJI_SUGGEST_LIMIT,
  findEmojiTrigger,
  loadEmojiIndex,
  normalizeEmojiQuery,
  replaceEmojiTrigger,
  searchEmoji,
} from '@/lib/emoji'
import type { CompactEmojiData, ShortcodeData } from '@/lib/emoji'

const index = buildEmojiIndex(data as CompactEmojiData[], github as ShortcodeData)
const at = (text: string) => findEmojiTrigger(text, text.length)

describe('findEmojiTrigger', () => {
  it('行頭・空白のあとの「:」で開く', () => {
    expect(at(':smi')).toEqual({ start: 0, end: 4, query: 'smi' })
    expect(at('こんにちは :わら')).toEqual({ start: 6, end: 9, query: 'わら' })
    expect(at('一行目\n:cat')).toEqual({ start: 4, end: 8, query: 'cat' })
    expect(at('あ　:ねこ')?.query).toBe('ねこ') // 全角の空白
  })

  it('「:」だけでも検出する (データの先読み用。検索語は空)', () => {
    expect(at('hello :')).toEqual({ start: 6, end: 7, query: '' })
  })

  it('全角の「：」でも開く', () => {
    expect(at('：わら')).toEqual({ start: 0, end: 3, query: 'わら' })
  })

  it('URL・時刻・単語の途中では開かない', () => {
    expect(at('https:')).toBeNull()
    expect(at('https://example.com')).toBeNull()
    expect(at('12:30')).toBeNull()
    expect(at('foo:bar')).toBeNull()
  })

  it('空白を挟んだり「:」で閉じたりしたら開かない', () => {
    expect(at(':smile ')).toBeNull()
    expect(at(':smile:')).toBeNull()
    expect(at(':smile: ok')).toBeNull()
  })

  it('カーソルの位置で判定する', () => {
    const text = ':smi and more'
    expect(findEmojiTrigger(text, 4)).toEqual({ start: 0, end: 4, query: 'smi' })
    expect(findEmojiTrigger(text, text.length)).toBeNull()
    expect(findEmojiTrigger(text, 99)).toBeNull()
  })

  it('長すぎる検索語では開かない', () => {
    expect(at(':' + 'a'.repeat(40))).toBeNull()
  })
})

describe('replaceEmojiTrigger', () => {
  it('「:検索語」を絵文字に置き換え、カーソルを絵文字の後ろに置く', () => {
    const text = 'やあ :smi です'
    const r = replaceEmojiTrigger(text, { start: 3, end: 7 }, '😄')
    expect(r.text).toBe('やあ 😄 です')
    expect(r.caret).toBe(3 + '😄'.length)
  })
})

describe('normalizeEmojiQuery', () => {
  it('全角英数・大文字・カタカナをそろえる', () => {
    expect(normalizeEmojiQuery('ＳＭＩＬＥ')).toBe('smile')
    expect(normalizeEmojiQuery('ハート')).toBe('はーと')
  })
})

describe('searchEmoji', () => {
  it('部品 (肌の色) や地域指標の文字は入れない', () => {
    expect(index.some((e) => e.emoji === '🏻')).toBe(false)
    expect(index.some((e) => e.emoji === '🇦')).toBe(false)
    expect(index.length).toBeGreaterThan(1500)
  })

  it('ショートコードで探す (完全一致が先頭)', () => {
    const r = searchEmoji(index, 'smile')
    expect(r[0].emoji).toBe('😄')
    expect(r[0].shortcodes).toContain('smile')
    expect(searchEmoji(index, 'smi').map((e) => e.emoji)).toContain('😄')
    expect(searchEmoji(index, 'thumbsup')[0].emoji).toBe('👍')
  })

  it('日本語の名前・タグで探す', () => {
    expect(searchEmoji(index, '笑顔').map((e) => e.emoji)).toContain('😄')
    expect(searchEmoji(index, '猫').map((e) => e.emoji)).toContain('🐈')
  })

  it('カタカナはひらがなでも探せる', () => {
    expect(searchEmoji(index, 'はーと').length).toBeGreaterThan(0)
  })

  it('ひらがなの読みで漢字の名前も探す', () => {
    const r = searchEmoji(index, 'わら').map((e) => e.emoji)
    expect(r).toContain('😄')
    expect(r).toContain('🤣')
    expect(searchEmoji(index, 'ねこ').map((e) => e.emoji)).toContain('🐈')
  })

  it('件数を制限する', () => {
    expect(searchEmoji(index, 'a').length).toBe(EMOJI_SUGGEST_LIMIT)
    expect(searchEmoji(index, 'face', 3).length).toBe(3)
  })

  it('見つからない・空のときは空', () => {
    expect(searchEmoji(index, 'zzzzqqqq')).toEqual([])
    expect(searchEmoji(index, '  ')).toEqual([])
  })
})

describe('loadEmojiIndex', () => {
  it('動的 import で読み込み、2 回目は同じものを返す', async () => {
    const a = await loadEmojiIndex()
    const b = await loadEmojiIndex()
    expect(a).toBe(b)
    expect(a.length).toBe(index.length)
  })
})
