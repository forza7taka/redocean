import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { applySyncedSettings, buildSyncedSettings, SYNC_COLLECTION } from '@/lib/settingsSync'
import { useSettingsStore } from '@/stores/settings'

const DID = 'did:plc:test'

describe('settingsSync', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('API キーと通知の許可は同期する内容に含めない', () => {
    const settings = useSettingsStore()
    settings.translation.apiKey = 'secret-key'
    settings.updateAccountPrefs(DID, { push: { ...settings.prefsFor(DID).push, enable: true } })
    const data = buildSyncedSettings(DID)
    expect(data.$type).toBe(SYNC_COLLECTION)
    expect(JSON.stringify(data)).not.toContain('secret-key')
    expect('enable' in data.account.push).toBe(false)
  })

  it('書き出した内容を別の端末で取り込める', () => {
    const settings = useSettingsStore()
    settings.handed = 'left'
    settings.display.hideCounts = true
    settings.features.chat = false
    settings.updateAccountPrefs(DID, { color: '#123456', postLangs: ['ja', 'en'] })
    const data = JSON.parse(JSON.stringify(buildSyncedSettings(DID)))

    setActivePinia(createPinia())
    const other = useSettingsStore()
    expect(applySyncedSettings(DID, data)).toBe(true)
    expect(other.handed).toBe('left')
    expect(other.display.hideCounts).toBe(true)
    expect(other.features.chat).toBe(false)
    expect(other.prefsFor(DID).color).toBe('#123456')
    expect(other.prefsFor(DID).postLangs).toEqual(['ja', 'en'])
  })

  it('スペースを使う機能のオン / オフは、公開の同期に入れず、取り込みもしない (#220・#221 を使っていることを公開しない)', () => {
    const settings = useSettingsStore()
    settings.features.closeFriends = true
    settings.features.sharedGroups = true
    settings.features.spaceSync = true
    const data = buildSyncedSettings(DID)
    for (const k of ['closeFriends', 'sharedGroups', 'spaceSync', 'spaceDeviceSync', 'privateBookmarks'])
      expect(k in data.app.features, k).toBe(false)
    expect(data.app.features.chat).toBe(true)

    setActivePinia(createPinia())
    const other = useSettingsStore()
    applySyncedSettings(DID, { app: { features: { closeFriends: true, privateBookmarks: true, chat: false } } })
    expect(other.features.closeFriends).toBe(false)
    expect(other.features.privateBookmarks).toBe(false)
    expect(other.features.chat).toBe(false)
  })

  it('知らない項目や型の違う値は取り込まない', () => {
    const settings = useSettingsStore()
    applySyncedSettings(DID, {
      app: {
        handed: 'up',
        locale: 'zz',
        display: { hideCounts: 'yes', unknown: true },
        features: { chat: 1 },
        translationTargetLang: '<script>',
      },
      account: { color: 'red; background:url(x)', postLangs: ['ja', 3, 'en', 'fr', 'de'], push: { like: false, enable: true } },
    })
    expect(settings.handed).toBe('right')
    expect(settings.locale).toBe(null)
    expect(settings.display.hideCounts).toBe(false)
    expect('unknown' in settings.display).toBe(false)
    expect(settings.features.chat).toBe(true)
    expect(settings.translation.targetLang).toBe('ja')
    const prefs = settings.prefsFor(DID)
    expect(prefs.color).toBe(null)
    expect(prefs.postLangs).toEqual(['ja', 'en', 'fr'])
    expect(prefs.push.like).toBe(false)
    // 通知の許可は端末ごとなので取り込まない
    expect(prefs.push.enable).toBe(false)
  })
})

describe('機能のオン / オフ', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('すべての機能が設定画面のどこかのまとまりに入っていて、文言がある', async () => {
    const { FEATURE_GROUPS } = await import('@/stores/settings')
    const messages = (await import('@/lang/message')).default
    const keys = Object.keys(useSettingsStore().features).sort()
    expect(FEATURE_GROUPS.flatMap((g) => g.keys).sort()).toEqual(keys)
    for (const lang of ['ja', 'en'] as const) {
      const feature = (messages[lang].settings as unknown as { feature: Record<string, string> }).feature
      for (const k of keys) expect(feature[k], `${lang}.${k}`).toBeTruthy()
    }
  })

  it('既定では、スペースを使う試験的な機能 (#217〜#221) のほかはすべてオン', async () => {
    const { SPACE_FEATURES } = await import('@/stores/settings')
    for (const [key, value] of Object.entries(useSettingsStore().features)) {
      expect(value, key).toBe(!(SPACE_FEATURES as readonly string[]).includes(key))
    }
  })
})
