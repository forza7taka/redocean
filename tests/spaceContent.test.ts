import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/agent', () => ({ resolvePds: vi.fn(async () => 'https://pds.example') }))

import { CIRCLE_SPACE_TYPE, GROUP_SPACE_TYPE } from '@/lib/space'
import { buildCirclePost, circleRefOf, parseCirclePost } from '@/lib/circle'
import { groupInfoProblem, listItemRkey, mergeListItems, parseGroupInfo, parseGroupListItem, parseGroupNote } from '@/lib/group'
import type { GroupListItem } from '@/lib/group'
import { createLoadGuard, isDid, isRecordKey, newTid, newestFirst, readDate, readLangs, textProblem } from '@/lib/spaceContent'
import { parseSharedRef } from '@/lib/spaceShare'

const A = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa'
const B = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb'
const C = 'did:plc:cccccccccccccccccccccccc'
const NOW = '2026-12-02T00:00:00.000Z'

describe('取り込みの共通の検証 (#220・#221)', () => {
  it('本文は空・300 書記素超・3000 バイト超を断る', () => {
    expect(textProblem('')).toBe('empty')
    expect(textProblem('   \n')).toBe('empty')
    expect(textProblem('a'.repeat(300))).toBe(null)
    expect(textProblem('a'.repeat(301))).toBe('tooLong')
    // 絵文字 (書記素 1 つが複数のコード単位) は書記素で数える
    expect(textProblem('👨‍👩‍👧'.repeat(300))).toBe('tooLong')
    expect(textProblem('👍'.repeat(300))).toBe(null)
  })

  it('DID・record-key・日時・言語の形を確かめる', () => {
    expect(isDid(A)).toBe(true)
    expect(isDid('did:web:example.com')).toBe(true)
    expect(isDid('https://example.com')).toBe(false)
    expect(isDid('did:plc:' + 'a'.repeat(3000))).toBe(false)
    expect(isRecordKey('3mabcdefghijk')).toBe(true)
    expect(isRecordKey('..')).toBe(false)
    expect(isRecordKey('a/b')).toBe(false)
    expect(readDate(NOW)).toBe(NOW)
    expect(readDate('yesterday')).toBe(null)
    expect(readDate('2026-13-45T99:99')).toBe(null)
    expect(readDate(12345)).toBe(null)
    expect(readLangs(['ja', 'en-US', '<script>', 3, 'fr', 'de'])).toEqual(['ja', 'en-US', 'fr'])
    expect(readLangs('ja')).toBe(undefined)
  })

  it('TID は 13 文字で、同じ時刻でも増える', () => {
    const a = newTid(1_800_000_000_000)
    const b = newTid(1_800_000_000_000)
    expect(a).toMatch(/^[2-7a-z]{13}$/)
    expect(b > a).toBe(true)
  })

  it('新しい順に並べる', () => {
    const items = [
      { rkey: 'a', createdAt: '2026-01-01T00:00:00Z' },
      { rkey: 'b', createdAt: '2026-03-01T00:00:00Z' },
      { rkey: 'c', createdAt: '2026-02-01T00:00:00Z' },
    ]
    expect(newestFirst(items).map((i) => i.rkey)).toEqual(['b', 'c', 'a'])
  })
})

describe('親しい友だちの投稿の取り込み (#220)', () => {
  it('正しい投稿だけを取り込み、知らない項目は捨てる', () => {
    const p = parseCirclePost(A, '3mabc', {
      $type: 'org.forza7.redocean.circlePost',
      text: 'こんにちは',
      createdAt: NOW,
      langs: ['ja'],
      embed: { $type: 'app.bsky.embed.external', external: { uri: 'javascript:alert(1)' } },
      facets: [{}],
    })
    expect(p).toEqual({ author: A, rkey: '3mabc', text: 'こんにちは', createdAt: NOW, langs: ['ja'] })
  })

  it('不正な値・長すぎる本文は捨てる', () => {
    expect(parseCirclePost(A, '3mabc', null)).toBe(null)
    expect(parseCirclePost(A, '3mabc', 'text')).toBe(null)
    expect(parseCirclePost(A, '3mabc', [{ text: 'a', createdAt: NOW }])).toBe(null)
    expect(parseCirclePost(A, '3mabc', { text: 42, createdAt: NOW })).toBe(null)
    expect(parseCirclePost(A, '3mabc', { text: '', createdAt: NOW })).toBe(null)
    expect(parseCirclePost(A, '3mabc', { text: 'a'.repeat(301), createdAt: NOW })).toBe(null)
    expect(parseCirclePost(A, '3mabc', { text: 'a'.repeat(100_000), createdAt: NOW })).toBe(null)
    expect(parseCirclePost(A, '3mabc', { text: 'a', createdAt: 'not a date' })).toBe(null)
    expect(parseCirclePost(A, '../x', { text: 'a', createdAt: NOW })).toBe(null)
  })

  it('書くレコードはテキスト・日時・言語だけで、空や長すぎる本文は断る', () => {
    expect(buildCirclePost('hi', ['ja'], new Date(NOW))).toEqual({ text: 'hi', createdAt: NOW, langs: ['ja'] })
    expect(buildCirclePost('hi', [], new Date(NOW))).toEqual({ text: 'hi', createdAt: NOW })
    expect(() => buildCirclePost('  ')).toThrow()
    expect(() => buildCirclePost('a'.repeat(301))).toThrow()
  })

  it('自分の親しい友だちのスペースは skey friends', () => {
    expect(circleRefOf(A).ref).toBe(`at:space/${A}/${CIRCLE_SPACE_TYPE}/friends`)
  })
})

describe('グループの取り込み (#221)', () => {
  it('groupInfo: 名前・説明・種類だけを取り込む', () => {
    expect(parseGroupInfo({ name: '読書会', kind: 'board', description: '月 1 回', owner: B, createdAt: NOW })).toEqual({
      name: '読書会',
      kind: 'board',
      description: '月 1 回',
    })
    expect(parseGroupInfo({ name: '読書会', kind: 'chat' })).toBe(null)
    expect(parseGroupInfo({ name: '', kind: 'list' })).toBe(null)
    expect(parseGroupInfo({ name: 'a'.repeat(65), kind: 'list' })).toBe(null)
    expect(parseGroupInfo({ name: 'ok', kind: 'list', description: 'a'.repeat(301) })).toBe(null)
    expect(parseGroupInfo({ name: 'ok', kind: 'list', description: 5 })).toBe(null)
    expect(parseGroupInfo('self')).toBe(null)
  })

  it('グループを作る前の確かめ', () => {
    expect(groupInfoProblem({ name: '' })).toBe('nameEmpty')
    expect(groupInfoProblem({ name: 'a'.repeat(65) })).toBe('nameTooLong')
    expect(groupInfoProblem({ name: 'ok', description: 'a'.repeat(301) })).toBe('descriptionTooLong')
    expect(groupInfoProblem({ name: 'ok', description: '' })).toBe(null)
  })

  it('掲示板の書き込み: 不正な値・長すぎる本文・知らない項目', () => {
    expect(parseGroupNote(B, '3m1', { text: 'やあ', createdAt: NOW, reply: 'x' })).toEqual({
      author: B,
      rkey: '3m1',
      text: 'やあ',
      createdAt: NOW,
    })
    expect(parseGroupNote(B, '3m1', { text: 'a'.repeat(301), createdAt: NOW })).toBe(null)
    expect(parseGroupNote('not-a-did', '3m1', { text: 'a', createdAt: NOW })).toBe(null)
    expect(parseGroupNote(B, '3m1', { text: 'a' })).toBe(null)
  })

  it('リストの項目: subject は DID だけ、メモは 100 書記素まで', () => {
    expect(parseGroupListItem(B, C, { subject: C, createdAt: NOW, note: 'おすすめ', extra: 1 })).toEqual({
      author: B,
      rkey: C,
      subject: C,
      createdAt: NOW,
      note: 'おすすめ',
    })
    expect(parseGroupListItem(B, 'x', { subject: 'https://evil.example', createdAt: NOW })).toBe(null)
    expect(parseGroupListItem(B, 'x', { subject: C, createdAt: NOW, note: 'a'.repeat(101) })).toBe(null)
    expect(parseGroupListItem(B, 'x', { subject: C, createdAt: NOW, note: 3 })).toBe(null)
    expect(parseGroupListItem(B, 'x', { subject: C, createdAt: NOW, note: '' })).toEqual({
      author: B,
      rkey: 'x',
      subject: C,
      createdAt: NOW,
    })
  })
})

describe('共同のリストのまとめ方 (#221)', () => {
  const item = (author: string, subject: string, createdAt: string, rkey = subject, note?: string): GroupListItem => ({
    author,
    subject,
    createdAt,
    rkey,
    ...(note ? { note } : {}),
  })

  it('同じ人は 1 つにまとめ、足した人とメモを集め、新しく足された順に並べる', () => {
    const merged = mergeListItems(
      [
        item(A, C, '2026-01-01T00:00:00Z', C, 'A のメモ'),
        item(B, C, '2026-03-01T00:00:00Z', C, 'B のメモ'),
        item(B, A, '2026-02-01T00:00:00Z'),
        // 同じ人が同じ相手を二度足しても (rkey が違っても) 足した人は 1 回
        item(A, C, '2026-01-02T00:00:00Z', 'other', 'A のメモ'),
      ],
      A,
    )
    expect(merged.map((e) => e.subject)).toEqual([C, A])
    expect(merged[0]).toEqual({
      subject: C,
      addedBy: [A, B],
      notes: [
        { author: A, note: 'A のメモ' },
        { author: B, note: 'B のメモ' },
      ],
      latestAt: '2026-03-01T00:00:00Z',
      myRkeys: [C, 'other'],
    })
    // 自分が足していない人は外せない
    expect(merged[1]!.myRkeys).toEqual([])
  })

  it('rkey は DID が使えればそれ (二度足しても 1 件)', () => {
    expect(listItemRkey(C, () => 'tid')).toBe(C)
    expect(listItemRkey('did:web:example.com%3A8080', () => 'tid')).toBe('tid')
  })
})

describe('招待の参照の検証', () => {
  it('種類・形の違う参照・長すぎる参照は受け付けない', () => {
    expect(parseSharedRef(`at:space/${A}/${GROUP_SPACE_TYPE}/3mabc`)?.authority).toBe(A)
    expect(parseSharedRef(`at:space/${A}/${GROUP_SPACE_TYPE}/` + 'a'.repeat(600))).toBe(null)
    expect(parseSharedRef(`at:space/${A}/${GROUP_SPACE_TYPE}/a b`)).toBe(null)
    expect(parseSharedRef(`at:space/https://evil/${GROUP_SPACE_TYPE}/x`)).toBe(null)
    expect(parseSharedRef(['x'])).toBe(null)
    expect(parseSharedRef(undefined)).toBe(null)
  })
})

describe('アカウントの切り替え', () => {
  it('切り替えたあとは、前のアカウントで始めた読み込みの結果を使わない', () => {
    const guard = createLoadGuard()
    const tokenA = guard.begin(A)
    expect(guard.isCurrent(tokenA, A)).toBe(true)
    // 表示中のアカウントが B に変わった
    expect(guard.isCurrent(tokenA, B)).toBe(false)
    // B で読み直し始めたら、A の読み込みは (A に戻っても) 古い
    const tokenB = guard.begin(B)
    expect(guard.isCurrent(tokenA, A)).toBe(false)
    expect(guard.isCurrent(tokenB, B)).toBe(true)
    guard.invalidate()
    expect(guard.isCurrent(tokenB, B)).toBe(false)
  })
})

describe('いじわるテストで見つけた境界 (#220・#221)', () => {
  it('未来すぎる日付は受け取らない (一覧の先頭に居座らない)。1 日先までは時計のずれとして受け取る', () => {
    expect(readDate('9999-12-31T23:59:59Z')).toBe(null)
    expect(readDate(new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString())).toBe(null)
    const soon = new Date(Date.now() + 3600 * 1000).toISOString()
    expect(readDate(soon)).toBe(soon)
  })

  it('ゼロ幅文字・見えない空白だけの本文は空として扱う', () => {
    expect(textProblem('​')).toBe('empty')
    expect(textProblem('​‍﻿ \n')).toBe('empty')
    expect(textProblem('ㅤ')).toBe('empty')
    expect(textProblem('a​')).toBe(null)
    expect(textProblem('👨‍👩‍👧')).toBe(null)
  })

  it('record-key で使えない "." と ".." の skey の参照は受け付けない', () => {
    expect(parseSharedRef(`at:space/did:plc:x/${GROUP_SPACE_TYPE}/..`)).toBe(null)
    expect(parseSharedRef(`at:space/did:plc:x/${CIRCLE_SPACE_TYPE}/.`)).toBe(null)
    expect(parseSharedRef(`at:space/did:plc:x/${GROUP_SPACE_TYPE}/a.b`)).not.toBe(null)
  })
})

describe('文字の数え方 (#226)', () => {
  it('textLength: バイトの上限だけを超えたときは bytes を返す (画面の文言と数をそろえる)', async () => {
    const { textLength, MAX_SPACE_TEXT_BYTES, MAX_SPACE_TEXT_GRAPHEMES } = await import('@/lib/spaceContent')
    const family = '👨‍👩‍👧'
    const len = textLength(family.repeat(200))
    expect(len.graphemes).toBe(200)
    expect(len.bytes).toBeGreaterThan(MAX_SPACE_TEXT_BYTES)
    expect(len.over).toBe('bytes')
    expect(textLength('a'.repeat(MAX_SPACE_TEXT_GRAPHEMES + 1)).over).toBe('graphemes')
    expect(textLength('a'.repeat(MAX_SPACE_TEXT_GRAPHEMES)).over).toBe(null)
    // 書記素とバイトの両方を超えたときは文字数で知らせる
    expect(textLength(family.repeat(301)).over).toBe('graphemes')
  })

  it('cutGraphemes: 書記素の境目で切る', async () => {
    const { cutGraphemes, graphemeCount } = await import('@/lib/spaceContent')
    expect(cutGraphemes('👨‍👩‍👧abc', 2)).toBe('👨‍👩‍👧a')
    expect(cutGraphemes('abc', 5)).toBe('abc')
    expect(graphemeCount(cutGraphemes('😀'.repeat(150), 100))).toBe(100)
  })

  it('リストのメモ: 画面の判定と取り込みの判定が同じ数え方 (書記素とバイト)', async () => {
    const { listNoteTooLong, MAX_LIST_NOTE_GRAPHEMES } = await import('@/lib/group')
    const ok = '👍'.repeat(MAX_LIST_NOTE_GRAPHEMES)
    // UTF-16 では 100 を超えるが、書記素では 100 (以前の maxlength では入れられなかった)
    expect(ok.length).toBeGreaterThan(MAX_LIST_NOTE_GRAPHEMES)
    expect(listNoteTooLong(ok)).toBe(false)
    expect(parseGroupListItem(A, B, { subject: B, note: ok, createdAt: NOW })?.note).toBe(ok)
    const tooLong = ok + '👍'
    expect(listNoteTooLong(tooLong)).toBe(true)
    expect(parseGroupListItem(A, B, { subject: B, note: tooLong, createdAt: NOW })).toBe(null)
  })
})
