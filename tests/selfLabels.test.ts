import { describe, expect, it } from 'vitest'
import { selfLabelKey, selfLabelValues } from '@/lib/selfLabels'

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
