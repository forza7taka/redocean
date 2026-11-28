import { BSKY_LABELER_DID, interpretLabelValueDefinitions } from '@atproto/api'
import type { AppBskyLabelerDefs, BskyPreferences, InterpretedLabelValueDefinition, LabelPreference } from '@atproto/api'

export type LabelerViewDetailed = AppBskyLabelerDefs.LabelerViewDetailed

/** Bluesky 公式のラベラー (外せない) */
export const OFFICIAL_LABELER_DID = BSKY_LABELER_DID

export function isOfficialLabeler(did: string): boolean {
  return did === OFFICIAL_LABELER_DID
}

export function isSubscribedLabeler(prefs: BskyPreferences | null | undefined, did: string): boolean {
  return Boolean(prefs?.moderationPrefs.labelers.some((l) => l.did === did))
}

/** 利用者が表示方法を選べるラベルか (! で始まるものは公式アプリでも設定できない) */
export function isConfigurableLabel(def: Pick<InterpretedLabelValueDefinition, 'identifier' | 'configurable'>): boolean {
  return def.configurable && !def.identifier.startsWith('!')
}

/** ラベラーが定義したラベル (設定できるものを先に並べる) */
export function labelerDefinitions(view: LabelerViewDetailed): InterpretedLabelValueDefinition[] {
  return interpretLabelValueDefinitions(view).sort((a, b) => Number(isConfigurableLabel(b)) - Number(isConfigurableLabel(a)))
}

/** ラベルごとの設定値 (未設定なら定義の既定値) */
export function labelPrefOf(
  prefs: BskyPreferences | null | undefined,
  labelerDid: string,
  def: Pick<InterpretedLabelValueDefinition, 'identifier' | 'defaultSetting'>,
): LabelPreference {
  const labeler = prefs?.moderationPrefs.labelers.find((l) => l.did === labelerDid)
  return labeler?.labels[def.identifier] ?? def.defaultSetting ?? 'warn'
}

/** 成人向けコンテンツを有効にしていないと設定できないラベル */
export function needsAdultContent(def: Pick<InterpretedLabelValueDefinition, 'flags'>): boolean {
  return def.flags.includes('adult')
}

/** 表示する言語に合うラベルの名前と説明 */
export function labelStrings(def: Pick<InterpretedLabelValueDefinition, 'identifier' | 'locales'>, locale: string) {
  const strings =
    def.locales.find((l) => l.lang === locale) ?? def.locales.find((l) => l.lang?.startsWith(locale.slice(0, 2))) ?? def.locales[0]
  return { name: strings?.name || def.identifier, description: strings?.description || '' }
}
