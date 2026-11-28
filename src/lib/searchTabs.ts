import { useSettingsStore } from '@/stores/settings'

/** ホームのタブにする検索語の上限 */
export const SEARCH_TABS_MAX = 10
/** 1 つの検索語の長さの上限 (文字数) */
export const SEARCH_TAB_MAX_LENGTH = 200

/** ホームのタブにする検索語の一覧を検証する (同期したデータなど外から来た値用) */
export function sanitizeSearchTabs(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const out: string[] = []
  for (const v of value) {
    if (typeof v !== 'string') continue
    const q = v.trim()
    // eslint-disable-next-line no-control-regex
    if (!q || q.length > SEARCH_TAB_MAX_LENGTH || /[\u0000-\u001f\u007f]/.test(q) || out.includes(q)) continue
    out.push(q)
    if (out.length >= SEARCH_TABS_MAX) break
  }
  return out
}

/** ホームのタブの id (保存済みフィードの id と重ならないよう接頭辞を付ける) */
export const searchTabId = (q: string) => `search:${q}`

export function hasSearchTab(q: string): boolean {
  return useSettingsStore().searchTabs.includes(q.trim())
}

/** 検索語をホームのタブに追加する。上限に達しているなどで追加できなければ false */
export function addSearchTab(q: string): boolean {
  const settings = useSettingsStore()
  const value = q.trim()
  if (!value || value.length > SEARCH_TAB_MAX_LENGTH) return false
  if (settings.searchTabs.includes(value)) return true
  if (settings.searchTabs.length >= SEARCH_TABS_MAX) return false
  settings.searchTabs = [...settings.searchTabs, value]
  return true
}

export function removeSearchTab(q: string): void {
  const settings = useSettingsStore()
  settings.searchTabs = settings.searchTabs.filter((x) => x !== q.trim())
}
