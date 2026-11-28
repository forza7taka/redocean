import type { AppBskyAgeassuranceDefs } from '@atproto/api'

/**
 * 年齢確認 (Age Assurance, app.bsky.ageassurance.*)。
 * 国・地域は、Bluesky が状態を計算するためだけに送る (この端末にも保存しない)。
 */

export type AgeAssuranceConfig = AppBskyAgeassuranceDefs.Config
export type AgeAssuranceRegion = AppBskyAgeassuranceDefs.ConfigRegion
export type AgeAssuranceState = AppBskyAgeassuranceDefs.State

export const STATUS_VALUES = ['unknown', 'pending', 'assured', 'blocked'] as const
export const ACCESS_VALUES = ['unknown', 'none', 'safe', 'full'] as const
export type AgeAssuranceStatus = (typeof STATUS_VALUES)[number]
export type AgeAssuranceAccess = (typeof ACCESS_VALUES)[number]

/** ISO 3166-1 alpha-2 の国・地域コード */
export const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
  'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG ' +
  'UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ')

const COUNTRY_SET = new Set(COUNTRY_CODES)

/** 端末の言語設定 (例: en-GB) に国が含まれていれば、その国を既定にする。推測はしない */
export function defaultCountry(languages: readonly string[]): string | null {
  for (const lang of languages) {
    try {
      const region = new Intl.Locale(lang).region?.toUpperCase()
      if (region && COUNTRY_SET.has(region)) return region
    } catch {
      // 不正な言語タグは無視する
    }
  }
  return null
}

/** 国の選択肢 (表示言語での名前順) */
export function countryOptions(locale: string): { title: string; value: string }[] {
  let names: Intl.DisplayNames | null = null
  try {
    names = new Intl.DisplayNames([locale], { type: 'region' })
  } catch {
    names = null
  }
  const collator = new Intl.Collator(locale)
  return COUNTRY_CODES.map((code) => ({ value: code, title: `${names?.of(code) ?? code} (${code})` })).sort((a, b) =>
    collator.compare(a.title, b.title),
  )
}

const forWeb = (r: AgeAssuranceRegion) => !r.platforms?.length || r.platforms.includes('web')

/** 国の中で個別の設定がある地域 (州など) のコード */
export function regionCodesOf(config: AgeAssuranceConfig | null, country: string | null): string[] {
  if (!config || !country) return []
  const codes = config.regions.filter((r) => forWeb(r) && r.countryCode === country && r.regionCode).map((r) => r.regionCode as string)
  return [...new Set(codes)].sort()
}

/**
 * 国・地域に当てはまる設定。地域ごとの設定を優先し、なければ国全体の設定を使う。
 * 当てはまる設定がなければ、その地域では年齢確認は求められていない。
 */
export function findRegionConfig(
  config: AgeAssuranceConfig | null,
  country: string | null,
  region: string | null = null,
): AgeAssuranceRegion | null {
  if (!config || !country) return null
  const regions = config.regions.filter((r) => forWeb(r) && r.countryCode === country)
  return (region ? regions.find((r) => r.regionCode === region) : undefined) ?? regions.find((r) => !r.regionCode) ?? null
}

/** 既知の値でなければ unknown として扱う (サーバが新しい値を返しても表示が壊れないように) */
export function normalizeStatus(v: string | undefined): AgeAssuranceStatus {
  return (STATUS_VALUES as readonly string[]).includes(v ?? '') ? (v as AgeAssuranceStatus) : 'unknown'
}
export function normalizeAccess(v: string | undefined): AgeAssuranceAccess {
  return (ACCESS_VALUES as readonly string[]).includes(v ?? '') ? (v as AgeAssuranceAccess) : 'unknown'
}

/** 年齢確認を始められる状態か (確認済み・利用不可では始めない) */
export function canBegin(regionConfig: AgeAssuranceRegion | null, state: AgeAssuranceState | null): boolean {
  if (!regionConfig) return false
  const status = normalizeStatus(state?.status)
  return status !== 'assured' && status !== 'blocked'
}

/** メールアドレスの簡単な形式チェック (正しいかどうかは Bluesky 側で確認する) */
export function isPlausibleEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
}

/** 手順のメールの言語 (表示言語に合わせる) */
export function beginLanguage(locale: string): string {
  const base = locale.toLowerCase().split('-')[0]
  return ['ja', 'en', 'es', 'de', 'pt', 'fr', 'ko'].includes(base) ? base : 'en'
}

export type BeginErrorKey = 'invalidEmail' | 'regionNotSupported' | 'invalidInitiation' | 'unknown'

/** begin のエラーを、表示する文言のキーにする */
export function beginErrorKey(e: unknown): BeginErrorKey {
  const name = typeof e === 'object' && e !== null ? (e as { error?: unknown }).error : undefined
  switch (name) {
    case 'InvalidEmail':
      return 'invalidEmail'
    case 'RegionNotSupported':
      return 'regionNotSupported'
    case 'InvalidInitiation':
      return 'invalidInitiation'
    default:
      return 'unknown'
  }
}
