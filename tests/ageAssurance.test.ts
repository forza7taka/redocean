import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import {
  ACCESS_VALUES,
  COUNTRY_CODES,
  STATUS_VALUES,
  beginErrorKey,
  beginLanguage,
  canBegin,
  countryOptions,
  defaultCountry,
  findRegionConfig,
  isPlausibleEmail,
  normalizeAccess,
  normalizeStatus,
  regionCodesOf,
} from '@/lib/ageAssurance'
import type { AgeAssuranceConfig } from '@/lib/ageAssurance'

const rule = { $type: 'app.bsky.ageassurance.defs#configRegionRuleDefault' as const, access: 'safe' }
const config: AgeAssuranceConfig = {
  regions: [
    { countryCode: 'GB', minAccessAge: 13, rules: [rule] },
    { countryCode: 'US', regionCode: 'TN', minAccessAge: 13, rules: [rule] },
    { countryCode: 'US', regionCode: 'SD', minAccessAge: 16, rules: [rule] },
    { countryCode: 'AU', minAccessAge: 16, platforms: ['ios', 'android'], rules: [rule] },
  ],
}

describe('lexicon との一致', () => {
  it('status / access の既知の値', () => {
    const defs = lexicons.get('app.bsky.ageassurance.defs')!.defs as unknown as Record<string, { knownValues: string[] }>
    expect([...STATUS_VALUES]).toEqual(defs.status!.knownValues)
    expect([...ACCESS_VALUES]).toEqual(defs.access!.knownValues)
  })
  it('begin のエラー', () => {
    const def = lexicons.getDef('app.bsky.ageassurance.begin') as unknown as { errors: { name: string }[] }
    const names = def.errors.map((e) => e.name)
    for (const n of ['InvalidEmail', 'RegionNotSupported', 'InvalidInitiation']) expect(names).toContain(n)
  })
})

describe('国・地域', () => {
  it('国コードは 2 文字で重複しない', () => {
    expect(COUNTRY_CODES.every((c) => /^[A-Z]{2}$/.test(c))).toBe(true)
    expect(new Set(COUNTRY_CODES).size).toBe(COUNTRY_CODES.length)
    expect(COUNTRY_CODES).toContain('JP')
    expect(COUNTRY_CODES).toContain('GB')
  })
  it('言語設定に国があればそれを既定にし、なければ推測しない', () => {
    expect(defaultCountry(['en-GB', 'en'])).toBe('GB')
    expect(defaultCountry(['ja', 'ja-JP'])).toBe('JP')
    expect(defaultCountry(['ja', 'en'])).toBeNull()
    expect(defaultCountry(['zh-Hant-TW'])).toBe('TW')
    expect(defaultCountry(['es-419'])).toBeNull()
    expect(defaultCountry(['not a tag'])).toBeNull()
  })
  it('国の選択肢は表示言語の名前', () => {
    const ja = countryOptions('ja')
    expect(ja).toHaveLength(COUNTRY_CODES.length)
    expect(ja.find((o) => o.value === 'GB')!.title).toContain('イギリス')
    expect(countryOptions('en').find((o) => o.value === 'GB')!.title).toContain('United Kingdom')
  })
  it('州ごとの設定がある国は州を選べる', () => {
    expect(regionCodesOf(config, 'US')).toEqual(['SD', 'TN'])
    expect(regionCodesOf(config, 'GB')).toEqual([])
    expect(regionCodesOf(null, 'US')).toEqual([])
  })
  it('当てはまる設定 (地域を優先、Web 以外の設定は除く)', () => {
    expect(findRegionConfig(config, 'GB')?.minAccessAge).toBe(13)
    expect(findRegionConfig(config, 'GB', 'ENG')?.countryCode).toBe('GB')
    expect(findRegionConfig(config, 'US')).toBeNull()
    expect(findRegionConfig(config, 'US', 'SD')?.minAccessAge).toBe(16)
    expect(findRegionConfig(config, 'US', 'CA')).toBeNull()
    expect(findRegionConfig(config, 'AU')).toBeNull()
    expect(findRegionConfig(config, 'JP')).toBeNull()
    expect(findRegionConfig(config, null)).toBeNull()
  })
})

describe('状態', () => {
  it('未知の値は unknown', () => {
    expect(normalizeStatus('pending')).toBe('pending')
    expect(normalizeStatus('something-new')).toBe('unknown')
    expect(normalizeAccess('full')).toBe('full')
    expect(normalizeAccess(undefined)).toBe('unknown')
  })
  it('確認済み・利用不可・対象外では始めない', () => {
    const gb = findRegionConfig(config, 'GB')
    expect(canBegin(gb, { status: 'unknown', access: 'safe' })).toBe(true)
    expect(canBegin(gb, { status: 'pending', access: 'safe' })).toBe(true)
    expect(canBegin(gb, { status: 'assured', access: 'full' })).toBe(false)
    expect(canBegin(gb, { status: 'blocked', access: 'none' })).toBe(false)
    expect(canBegin(null, { status: 'unknown', access: 'unknown' })).toBe(false)
  })
})

describe('開始', () => {
  it('メールアドレスの形式', () => {
    expect(isPlausibleEmail(' me@example.com ')).toBe(true)
    expect(isPlausibleEmail('me@example')).toBe(false)
    expect(isPlausibleEmail('me example.com')).toBe(false)
    expect(isPlausibleEmail('')).toBe(false)
  })
  it('メールの言語は表示言語に合わせる', () => {
    expect(beginLanguage('ja')).toBe('ja')
    expect(beginLanguage('en')).toBe('en')
  })
  it('エラーを文言のキーにする', () => {
    expect(beginErrorKey({ error: 'InvalidEmail' })).toBe('invalidEmail')
    expect(beginErrorKey({ error: 'RegionNotSupported' })).toBe('regionNotSupported')
    expect(beginErrorKey({ error: 'InvalidInitiation' })).toBe('invalidInitiation')
    expect(beginErrorKey(new Error('network'))).toBe('unknown')
    expect(beginErrorKey(null)).toBe('unknown')
  })
})
