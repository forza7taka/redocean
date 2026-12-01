import { defineStore } from 'pinia'
import type { SoftMuteEntry } from '@/stores/settings'

/** リポストを隠す相手を保存する localStorage のキー (#104) */
export const HIDDEN_REPOSTERS_KEY = 'redocean-hidden-reposters'
const LEGACY_KEY = 'redocean-settings'

export type HiddenReposters = Record<string, SoftMuteEntry[]>

/** 形を確かめて取り込む (他のタブ・古い保存から読むため) */
export function sanitizeHiddenReposters(value: unknown): HiddenReposters | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const next: HiddenReposters = {}
  for (const [did, list] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue
    next[did] = list.filter((e): e is SoftMuteEntry => typeof e?.did === 'string' && typeof e?.handle === 'string')
  }
  return next
}

/**
 * 以前は settings ストア (redocean-settings) の hiddenReposters に保存していた。
 * 新しいキーがまだなければ移す (settings ストアを読み込む前に呼ぶ)
 */
export function migrateLegacyHiddenReposters(storage: Storage = localStorage) {
  try {
    if (storage.getItem(HIDDEN_REPOSTERS_KEY) !== null) return
    const raw = storage.getItem(LEGACY_KEY)
    if (!raw) return
    const legacy = sanitizeHiddenReposters((JSON.parse(raw) as { hiddenReposters?: unknown })?.hiddenReposters)
    if (legacy && Object.keys(legacy).length) storage.setItem(HIDDEN_REPOSTERS_KEY, JSON.stringify({ byAccount: legacy }))
  } catch {
    // 読めなければ移さない
  }
}

/**
 * リポストを隠す相手 (アカウントの DID → 相手)。誰をどうしたかに当たるため端末にだけ保存し、設定の同期に入れない。
 * 設定とは別のキーに保存する (ほかのタブの変更を取り込んだときに、設定全体を古い内容で書き戻さないため)
 */
export const useHiddenRepostersStore = defineStore('hiddenReposters', {
  state: () => ({ byAccount: {} as HiddenReposters }),
  persist: {
    key: HIDDEN_REPOSTERS_KEY,
    storage: localStorage,
  },
})
