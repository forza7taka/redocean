import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { addSearchTab, hasSearchTab, removeSearchTab, sanitizeSearchTabs, SEARCH_TABS_MAX } from '@/lib/searchTabs'
import { applySyncedSettings, buildSyncedSettings } from '@/lib/settingsSync'
import { useSettingsStore } from '@/stores/settings'

const DID = 'did:plc:test'

describe('searchTabs', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('検索語をホームのタブに追加・削除する (同じものは 1 つ)', () => {
    expect(addSearchTab(' #bluesky ')).toBe(true)
    expect(addSearchTab('#bluesky')).toBe(true)
    expect(useSettingsStore().searchTabs).toEqual(['#bluesky'])
    expect(hasSearchTab('#bluesky')).toBe(true)
    removeSearchTab('#bluesky')
    expect(hasSearchTab('#bluesky')).toBe(false)
  })

  it('上限を超えては追加しない', () => {
    for (let i = 0; i < SEARCH_TABS_MAX; i++) expect(addSearchTab(`q${i}`)).toBe(true)
    expect(addSearchTab('one more')).toBe(false)
    expect(addSearchTab('')).toBe(false)
    expect(useSettingsStore().searchTabs).toHaveLength(SEARCH_TABS_MAX)
  })

  it('外から来た値は検証してから使う', () => {
    expect(sanitizeSearchTabs('x')).toBe(null)
    expect(sanitizeSearchTabs(['a', 1, ' a ', '', 'b\u0000', 'x'.repeat(201), 'c'])).toEqual(['a', 'c'])
    expect(sanitizeSearchTabs(Array.from({ length: 30 }, (_, i) => `q${i}`))).toHaveLength(SEARCH_TABS_MAX)
  })

  it('検索のタブは公開される設定の同期に入れない (何を検索しているかが外から分かるため)', () => {
    addSearchTab('#art')
    const data = JSON.parse(JSON.stringify(buildSyncedSettings(DID)))
    expect(JSON.stringify(data)).not.toContain('#art')
    setActivePinia(createPinia())
    applySyncedSettings(DID, { app: { searchTabs: ['#photo'] } })
    expect(useSettingsStore().searchTabs).toEqual([])
  })
})
