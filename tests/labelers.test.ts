import { describe, expect, it } from 'vitest'
import type { BskyPreferences } from '@atproto/api'
import {
  OFFICIAL_LABELER_DID,
  isConfigurableLabel,
  isOfficialLabeler,
  isSubscribedLabeler,
  labelPrefOf,
  labelStrings,
  labelerDefinitions,
  needsAdultContent,
} from '@/lib/labelers'
import type { LabelerViewDetailed } from '@/lib/labelers'

const LABELER = 'did:plc:labeler'

const prefs = {
  moderationPrefs: {
    adultContentEnabled: false,
    labels: {},
    labelers: [
      { did: OFFICIAL_LABELER_DID, labels: {} },
      { did: LABELER, labels: { spam: 'ignore' } },
    ],
    mutedWords: [],
    hiddenPosts: [],
  },
} as unknown as BskyPreferences

const view = {
  uri: `at://${LABELER}/app.bsky.labeler.service/self`,
  cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
  creator: { did: LABELER, handle: 'labeler.test' },
  indexedAt: '2026-11-28T00:00:00.000Z',
  policies: {
    labelValues: ['!hide', 'spam', 'nsfw-art'],
    labelValueDefinitions: [
      { identifier: '!hide', severity: 'alert', blurs: 'content', locales: [{ lang: 'en', name: 'Hide', description: '' }] },
      {
        identifier: 'spam',
        severity: 'inform',
        blurs: 'none',
        defaultSetting: 'hide',
        locales: [
          { lang: 'en', name: 'Spam', description: 'Spam posts' },
          { lang: 'ja', name: 'スパム', description: 'スパム投稿' },
        ],
      },
      { identifier: 'nsfw-art', severity: 'none', blurs: 'media', adultOnly: true, locales: [] },
    ],
  },
} as unknown as LabelerViewDetailed

describe('ラベラー', () => {
  it('公式のラベラーを判定する', () => {
    expect(isOfficialLabeler(OFFICIAL_LABELER_DID)).toBe(true)
    expect(isOfficialLabeler(LABELER)).toBe(false)
  })

  it('購読しているかを preferences から判定する', () => {
    expect(isSubscribedLabeler(prefs, LABELER)).toBe(true)
    expect(isSubscribedLabeler(prefs, 'did:plc:other')).toBe(false)
    expect(isSubscribedLabeler(null, LABELER)).toBe(false)
  })

  it('ラベルの定義を読み、設定できるものを先に並べる', () => {
    const defs = labelerDefinitions(view)
    expect(defs.map((d) => d.identifier)).toEqual(['spam', 'nsfw-art', '!hide'])
    expect(isConfigurableLabel(defs.find((d) => d.identifier === '!hide')!)).toBe(false)
    expect(isConfigurableLabel(defs.find((d) => d.identifier === 'spam')!)).toBe(true)
    expect(needsAdultContent(defs.find((d) => d.identifier === 'nsfw-art')!)).toBe(true)
  })

  it('ラベルごとの設定値 (未設定なら既定値)', () => {
    const defs = labelerDefinitions(view)
    expect(
      labelPrefOf(
        prefs,
        LABELER,
        defs.find((d) => d.identifier === 'spam')!,
      ),
    ).toBe('ignore')
    expect(
      labelPrefOf(
        prefs,
        'did:plc:other',
        defs.find((d) => d.identifier === 'spam')!,
      ),
    ).toBe('hide')
  })

  it('表示言語に合う名前を選び、なければ識別子を使う', () => {
    const defs = labelerDefinitions(view)
    const spam = defs.find((d) => d.identifier === 'spam')!
    expect(labelStrings(spam, 'ja').name).toBe('スパム')
    expect(labelStrings(spam, 'fr').name).toBe('Spam')
    expect(
      labelStrings(
        defs.find((d) => d.identifier === 'nsfw-art')!,
        'ja',
      ).name,
    ).toBe('nsfw-art')
  })
})
