/**
 * 画面の表示言語。
 * 日本語・英語に加え、Bluesky の投稿言語の上位 (スペイン語・ドイツ語・ポルトガル語・フランス語・韓国語) に対応する (議事録 26)。
 * ポルトガル語は話者の中心であるブラジル向け (pt-BR)。
 */
export const LOCALES = [
  { code: 'ja', name: '日本語', vuetify: 'ja' },
  { code: 'en', name: 'English', vuetify: 'en' },
  { code: 'es', name: 'Español', vuetify: 'es' },
  { code: 'de', name: 'Deutsch', vuetify: 'de' },
  { code: 'pt-BR', name: 'Português (Brasil)', vuetify: 'pt' },
  { code: 'fr', name: 'Français', vuetify: 'fr' },
  { code: 'ko', name: '한국어', vuetify: 'ko' },
] as const

export type AppLocale = (typeof LOCALES)[number]['code']

export const LOCALE_CODES: readonly AppLocale[] = LOCALES.map((l) => l.code)

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (LOCALE_CODES as readonly string[]).includes(value)
}

/**
 * 端末の言語設定から表示言語を選ぶ (対応していなければ英語)。
 * "pt" や "pt-PT" はブラジル向けのポルトガル語、"es-MX" はスペイン語、のように主言語で合わせる。
 */
export function detectLocale(languages: readonly string[] | undefined): AppLocale {
  for (const lang of languages ?? []) {
    if (!lang) continue
    const lower = lang.toLowerCase()
    const exact = LOCALE_CODES.find((c) => c.toLowerCase() === lower)
    if (exact) return exact
    const base = lower.split('-')[0]
    const byBase = LOCALE_CODES.find((c) => c.toLowerCase().split('-')[0] === base)
    if (byBase) return byBase
  }
  return 'en'
}

/** Vuetify の部品の言語コード */
export function vuetifyLocaleOf(locale: AppLocale): string {
  return LOCALES.find((l) => l.code === locale)?.vuetify ?? 'en'
}
