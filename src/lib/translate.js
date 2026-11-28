import { useSettingsStore } from '@/stores/settings'

/** Google Cloud Translation API (v2) で翻訳する。API キーは URL ではなくヘッダーで送る。 */
export async function translate(text) {
  const settings = useSettingsStore()
  const { apiKey, targetLang } = settings.translation
  if (!apiKey) {
    throw new Error('Translation API key is not set')
  }
  const res = await fetch('https://translation.googleapis.com/language/translate/v2', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': apiKey,
    },
    body: JSON.stringify({ q: text, target: targetLang || 'ja', format: 'text' }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body?.error?.message ?? `Translation failed (${res.status})`)
  }
  const body = await res.json()
  return body.data.translations[0].translatedText
}
