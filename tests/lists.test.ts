import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import {
  CURATE_LIST,
  MAX_LIST_DESCRIPTION_GRAPHEMES,
  MAX_LIST_NAME_BYTES,
  MOD_LIST,
  buildListItemRecord,
  buildListRecord,
  isModList,
  listRoute,
  listUri,
  listWebUrl,
  validateListInput,
} from '@/lib/lists'

const DID = 'did:plc:z72i7hdynmk6r22z27h6tvur'
const NOW = '2026-11-28T00:00:00.000Z'

describe('リストの上限 (lexicon)', () => {
  it('定数が lexicon と一致する', () => {
    const def = lexicons.getDef('app.bsky.graph.list') as unknown as {
      record: { properties: { name: { maxLength: number }; description: { maxGraphemes: number } } }
    }
    expect(def.record.properties.name.maxLength).toBe(MAX_LIST_NAME_BYTES)
    expect(def.record.properties.description.maxGraphemes).toBe(MAX_LIST_DESCRIPTION_GRAPHEMES)
  })

  it('名前は必須で、UTF-8 で 64 バイトまで', () => {
    expect(validateListInput({ name: '  ', description: '' })).toBe('nameRequired')
    expect(validateListInput({ name: 'a'.repeat(64), description: '' })).toBe(null)
    expect(validateListInput({ name: 'a'.repeat(65), description: '' })).toBe('nameTooLong')
    // 日本語は 1 文字 3 バイト
    expect(validateListInput({ name: 'あ'.repeat(21), description: '' })).toBe(null)
    expect(validateListInput({ name: 'あ'.repeat(22), description: '' })).toBe('nameTooLong')
  })

  it('説明は 300 書記素まで', () => {
    expect(validateListInput({ name: 'x', description: 'あ'.repeat(300) })).toBe(null)
    expect(validateListInput({ name: 'x', description: 'あ'.repeat(301) })).toBe('descriptionTooLong')
    // 絵文字の結合は 1 書記素
    expect(validateListInput({ name: 'x', description: '👨‍👩‍👧'.repeat(150) })).toBe(null)
  })
})

describe('レコード', () => {
  it('作成するリストのレコードが lexicon の検証を通る', () => {
    for (const purpose of [CURATE_LIST, MOD_LIST]) {
      const record = buildListRecord({ name: ' 友達 ', description: ' 説明 ', purpose }, NOW)
      expect(record.name).toBe('友達')
      expect(record.description).toBe('説明')
      expect(() => lexicons.assertValidRecord('app.bsky.graph.list', record)).not.toThrow()
    }
  })

  it('説明を空にすると description と facets を消し、種類・作成日時・アイコンは引き継ぐ', () => {
    const existing = {
      $type: 'app.bsky.graph.list',
      purpose: MOD_LIST,
      name: 'old',
      description: 'old',
      descriptionFacets: [],
      createdAt: '2024-01-01T00:00:00.000Z',
      avatar: { $type: 'blob', ref: { $link: 'x' }, mimeType: 'image/png', size: 1 },
    }
    const record = buildListRecord({ name: 'new', description: '', purpose: CURATE_LIST }, NOW, undefined, existing as never)
    expect(record.purpose).toBe(MOD_LIST)
    expect(record.createdAt).toBe('2024-01-01T00:00:00.000Z')
    expect('description' in record).toBe(false)
    expect('descriptionFacets' in record).toBe(false)
    expect(record.avatar).toEqual(existing.avatar)
  })

  it('listitem と listblock のレコードが lexicon の検証を通る', () => {
    const uri = listUri(DID, '3lvpca43j5z26')
    expect(() => lexicons.assertValidRecord('app.bsky.graph.listitem', buildListItemRecord(uri, DID, NOW))).not.toThrow()
    // ブロックリストの購読 (agent.blockModList と同じ形)
    expect(() =>
      lexicons.assertValidRecord('app.bsky.graph.listblock', { $type: 'app.bsky.graph.listblock', subject: uri, createdAt: NOW }),
    ).not.toThrow()
  })
})

describe('URL', () => {
  it('画面のルートと bsky.app の URL', () => {
    const view = { uri: listUri(DID, 'abc'), creator: { handle: 'bsky.app' } }
    expect(listRoute(view)).toEqual({ name: 'list', params: { handle: 'bsky.app', rkey: 'abc' } })
    expect(listRoute({ uri: view.uri })).toEqual({ name: 'list', params: { handle: DID, rkey: 'abc' } })
    expect(listWebUrl(view)).toBe('https://bsky.app/profile/bsky.app/lists/abc')
    expect(isModList({ purpose: MOD_LIST })).toBe(true)
    expect(isModList({ purpose: CURATE_LIST })).toBe(false)
  })
})
