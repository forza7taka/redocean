import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import {
  buildAccountSelfLabels,
  MAX_SELF_LABELS,
  readAccountSelfLabels,
  sameAccountSelfLabels,
  SelfLabelsLimitError,
  selfLabelKey,
  selfLabelValues,
} from '@/lib/selfLabels'

const AUTHOR = 'did:plc:author'

describe('自己ラベル', () => {
  it('レコードの selfLabels と、投稿者が付けた post.labels を重複なく取り出す', () => {
    const post = {
      author: { did: AUTHOR },
      labels: [
        { src: AUTHOR, val: 'nudity' },
        { src: 'did:plc:labeler', val: 'spam' },
        { src: AUTHOR, val: 'graphic-media' },
      ],
      record: {
        text: '',
        labels: { $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'nudity' }, { val: 'sexual' }] },
      },
    }
    expect(selfLabelValues(post)).toEqual(['nudity', 'graphic-media', 'sexual'])
  })

  it('取り消し (neg)・不正な値・別の形式のレコードは無視する', () => {
    const post = {
      author: { did: AUTHOR },
      labels: [
        { src: AUTHOR, val: 'porn', neg: true },
        { src: AUTHOR, val: 3 },
        { src: AUTHOR, val: 'x'.repeat(200) },
      ],
      record: { labels: { $type: 'other', values: [{ val: 'sexual' }] } },
    }
    expect(selfLabelValues(post)).toEqual([])
    expect(selfLabelValues(null)).toEqual([])
  })

  it('既知の値には文言のキー、知らない値には null を返す', () => {
    expect(selfLabelKey('porn')).toBe('moderation.labels.porn')
    expect(selfLabelKey('!no-unauthenticated')).toBe('displayPlus.selfLabel.noUnauthenticated')
    expect(selfLabelKey('custom')).toBeNull()
  })
})

describe('アカウントの自己ラベル (#105)', () => {
  const existing = {
    $type: 'com.atproto.label.defs#selfLabels',
    values: [{ val: '!no-unauthenticated' }, { val: 'sexual' }, { val: 'porn' }, { val: 'graphic-media' }],
  }

  it('上限の値を lexicon から確認する', () => {
    const def = lexicons.getDef('com.atproto.label.defs#selfLabels') as unknown as { properties: { values: { maxLength: number } } }
    expect(def.properties.values.maxLength).toBe(MAX_SELF_LABELS)
  })

  it('レコードから現在の申告を読む (成人向けが複数なら最も強いもの)', () => {
    expect(readAccountSelfLabels(existing)).toEqual({ adult: 'porn', graphic: true })
    expect(readAccountSelfLabels(undefined)).toEqual({ adult: null, graphic: false })
    expect(readAccountSelfLabels({ $type: 'other', values: [{ val: 'porn' }] })).toEqual({ adult: null, graphic: false })
    expect(readAccountSelfLabels({ $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'nudity' }, { val: 1 }] })).toEqual({
      adult: 'nudity',
      graphic: false,
    })
  })

  it('redocean が扱わない値 (!no-unauthenticated など) は残し、成人向けは 1 つにする', () => {
    const labels = buildAccountSelfLabels(existing, { adult: 'nudity', graphic: false })
    expect(labels).toEqual({ $type: 'com.atproto.label.defs#selfLabels', values: [{ val: '!no-unauthenticated' }, { val: 'nudity' }] })
  })

  it('値がなくなれば labels を消す (undefined)', () => {
    expect(buildAccountSelfLabels(undefined, { adult: null, graphic: false })).toBeUndefined()
    const onlyPorn = { $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'porn' }] }
    expect(buildAccountSelfLabels(onlyPorn, { adult: null, graphic: false })).toBeUndefined()
  })

  it('上限 (10 件) を超えない', () => {
    const many = { $type: 'com.atproto.label.defs#selfLabels', values: Array.from({ length: 10 }, (_, i) => ({ val: `x${i}` })) }
    const labels = buildAccountSelfLabels(many, { adult: 'porn', graphic: true })
    expect(labels?.values).toHaveLength(10)
    expect(labels?.values.slice(-2)).toEqual([{ val: 'porn' }, { val: 'graphic-media' }])
  })

  it('上限を超えるときは ! で始まる値を優先して残し、それでも入らなければエラーにする', () => {
    const vals = (xs: string[]) => ({ $type: 'com.atproto.label.defs#selfLabels', values: xs.map((val) => ({ val })) })
    const others = Array.from({ length: 9 }, (_, i) => `x${i}`)
    const labels = buildAccountSelfLabels(vals([...others, '!no-unauthenticated']), { adult: 'porn', graphic: true })
    expect(labels?.values).toHaveLength(MAX_SELF_LABELS)
    expect(labels?.values.map((v) => v.val)).toContain('!no-unauthenticated')
    expect(labels?.values.slice(-2)).toEqual([{ val: 'porn' }, { val: 'graphic-media' }])
    // ! で始まる値と選んだ値だけで上限を超えるときは、黙って消さずにエラー
    const bangs = Array.from({ length: 9 }, (_, i) => `!x${i}`)
    expect(() => buildAccountSelfLabels(vals(bangs), { adult: 'porn', graphic: true })).toThrow(SelfLabelsLimitError)
    expect(buildAccountSelfLabels(vals(bangs), { adult: 'porn', graphic: false })?.values).toHaveLength(10)
  })

  it('プロフィールのレコードとして lexicon の検証を通る', () => {
    const record = {
      $type: 'app.bsky.actor.profile',
      displayName: 'me',
      labels: buildAccountSelfLabels(existing, { adult: 'sexual', graphic: true }),
    }
    expect(() => lexicons.assertValidRecord('app.bsky.actor.profile', record)).not.toThrow()
  })

  it('変更があったかを比べる', () => {
    expect(sameAccountSelfLabels({ adult: 'porn', graphic: false }, { adult: 'porn', graphic: false })).toBe(true)
    expect(sameAccountSelfLabels({ adult: 'porn', graphic: false }, { adult: null, graphic: false })).toBe(false)
  })
})
