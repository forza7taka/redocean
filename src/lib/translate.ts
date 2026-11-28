import { useSettingsStore } from '@/stores/settings'

interface TranslateResponse {
  data: { translations: { translatedText: string }[] }
}

/** Google Cloud Translation API (v2) で翻訳する。API キーは URL ではなくヘッダーで送る。 */
export async function translate(text: string): Promise<string> {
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
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
    throw new Error(body.error?.message ?? `Translation failed (${res.status})`)
  }
  const body = (await res.json()) as TranslateResponse
  return body.data.translations[0].translatedText
}
