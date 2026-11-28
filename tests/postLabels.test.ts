import { describe, expect, it } from 'vitest'
import { jsonToLex, lexicons } from '@atproto/api'
import { ADULT_LABELS, buildSelfLabels, isAdultLabel, labelValues, NO_LABELS, shouldRemindLabels } from '@/lib/postLabels'

const image = {
  $type: 'app.bsky.embed.images',
  images: [
    {
      alt: '',
      image: {
        $type: 'blob',
        ref: { $link: 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku' },
        mimeType: 'image/jpeg',
        size: 1000,
      },
    },
  ],
}

describe('自分の投稿への内容ラベル (#100)', () => {
  it('成人向けは 1 つ、刺激の強いメディアは同時に付けられる', () => {
    expect(labelValues({ adult: 'nudity', graphic: true })).toEqual(['nudity', 'graphic-media'])
    expect(labelValues({ adult: null, graphic: false })).toEqual([])
  })

  it('lexicon の selfLabels の値 (knownValues) を使う', () => {
    const known = (lexicons.getDef('com.atproto.label.defs#labelValue') as { knownValues: string[] }).knownValues
    for (const v of [...ADULT_LABELS, 'graphic-media']) expect(known).toContain(v)
  })

  it('メディアがあるときだけ labels を書き、投稿レコードは lexicon の検証を通る', () => {
    const labels = buildSelfLabels({ adult: 'porn', graphic: true }, true)
    expect(labels).toEqual({ $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'porn' }, { val: 'graphic-media' }] })
    const record = { $type: 'app.bsky.feed.post', text: '', createdAt: new Date().toISOString(), embed: image, labels }
    expect(() => lexicons.assertValidRecord('app.bsky.feed.post', jsonToLex(record))).not.toThrow()
  })

  it('メディアがない・ラベルがないときは書かない', () => {
    expect(buildSelfLabels({ adult: 'sexual', graphic: false }, false)).toBeUndefined()
    expect(buildSelfLabels(NO_LABELS, true)).toBeUndefined()
  })

  it('知らない値は成人向けのラベルとして扱わない', () => {
    expect(isAdultLabel('gore')).toBe(false)
    expect(labelValues({ adult: 'x' as never, graphic: false })).toEqual([])
  })

  it('付け忘れの注意はメディアがあってラベルがないときだけ', () => {
    expect(shouldRemindLabels(NO_LABELS, true)).toBe(true)
    expect(shouldRemindLabels(NO_LABELS, false)).toBe(false)
    expect(shouldRemindLabels({ adult: null, graphic: true }, true)).toBe(false)
  })
})
