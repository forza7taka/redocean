import { defineStore } from 'pinia'

export const DEFAULT_PUSH = {
  enable: false,
  follow: true,
  repost: true,
  reply: true,
  like: true,
  mention: true,
  quote: true,
}

/** この端末に保存するアプリ固有の設定 (Bluesky サーバ側の設定は preferences を利用) */
export const useSettingsStore = defineStore('settings', {
  state: () => ({
    /** 'right' | 'left' : 投稿ボタンを寄せる側 */
    handed: 'right',
    /** 'ja' | 'en' | null : 画面の表示言語 (null は端末の言語に従う) */
    locale: null,
    translation: {
      apiKey: '',
      targetLang: 'ja',
    },
    /** アカウントごとの設定 (キーは DID) */
    accountPrefs: {},
  }),
  getters: {
    prefsFor: (s) => (did) => {
      const p = s.accountPrefs[did] ?? {}
      return {
        color: p.color ?? null,
        postLangs: p.postLangs ?? [],
        push: { ...DEFAULT_PUSH, ...(p.push ?? {}) },
      }
    },
  },
  actions: {
    updateAccountPrefs(did, patch) {
      const current = this.prefsFor(did)
      this.accountPrefs[did] = { ...current, ...patch }
    },
  },
  persist: {
    key: 'redocean-settings',
    storage: localStorage,
  },
})
