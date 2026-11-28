import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import { buildOptOutRecord, isCanonicalListUri, optOutAction, optOutRkeyOf, REFERENCE_LIST } from '@/lib/listOptOut'

const LIST = 'at://did:plc:creator/app.bsky.graph.list/3kpacklist22'
const ME = 'did:plc:me'

describe('リスト / スターターパックから外してもらう (#121)', () => {
  it('lexicon が SDK にある', () => {
    expect(lexicons.getDef('app.bsky.graph.referencelistoptout')).toBeTruthy()
  })

  it('外してもらうレコードは lexicon の検証を通る', () => {
    const record = buildOptOutRecord(LIST, '2026-11-28T00:00:00.000Z')
    expect(record).toEqual({ $type: 'app.bsky.graph.referencelistoptout', subject: LIST, createdAt: '2026-11-28T00:00:00.000Z' })
    expect(() => lexicons.assertValidRecord('app.bsky.graph.referencelistoptout', record)).not.toThrow()
  })

  it('リストの URI は DID 形式に限る (ハンドル形式・他のコレクションは作らない)', () => {
    expect(isCanonicalListUri(LIST)).toBe(true)
    expect(isCanonicalListUri('at://alice.test/app.bsky.graph.list/3k')).toBe(false)
    expect(isCanonicalListUri('at://did:plc:creator/app.bsky.graph.starterpack/3k')).toBe(false)
    expect(isCanonicalListUri(undefined)).toBe(false)
    expect(() => buildOptOutRecord('at://alice.test/app.bsky.graph.list/3k', '2026-11-28T00:00:00.000Z')).toThrow()
  })

  it('メンバーで作成者でなく、参照用リストのときだけ外してもらえる。レコードがあれば取り消せる', () => {
    const base = { isCreator: false, isMember: true, purpose: REFERENCE_LIST, optOutUri: undefined }
    expect(optOutAction(base)).toBe('optOut')
    expect(optOutAction({ ...base, isCreator: true })).toBe(null)
    expect(optOutAction({ ...base, isMember: false })).toBe(null)
    expect(optOutAction({ ...base, purpose: 'app.bsky.graph.defs#curatelist' })).toBe(null)
    expect(optOutAction({ ...base, optOutUri: `at://${ME}/app.bsky.graph.referencelistoptout/3k` })).toBe('undo')
    expect(optOutAction({ ...base, isMember: false, optOutUri: `at://${ME}/app.bsky.graph.referencelistoptout/3k` })).toBe('undo')
  })

  it('取り消しで消すのは自分のリポジトリの referencelistoptout のレコードだけ', () => {
    expect(optOutRkeyOf(`at://${ME}/app.bsky.graph.referencelistoptout/3kabc`, ME)).toBe('3kabc')
    expect(optOutRkeyOf('at://did:plc:other/app.bsky.graph.referencelistoptout/3kabc', ME)).toBe(null)
    expect(optOutRkeyOf(`at://${ME}/app.bsky.graph.block/3kabc`, ME)).toBe(null)
    expect(optOutRkeyOf(undefined, ME)).toBe(null)
  })
})
