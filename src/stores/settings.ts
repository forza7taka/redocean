import { defineStore } from 'pinia'
import type { AccountPrefs, AppLocale, Handed, PushPrefs } from '@/types'

export interface SyncState {
  /** Bluesky のアカウントに設定を保存して、他の端末と同期する */
  enabled: boolean
  /** 最後に保存 / 読み込みした設定の更新日時 (同期レコードの updatedAt) */
  syncedAt: string | null
}

export const DEFAULT_PUSH: PushPrefs = {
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
    /** 投稿ボタンを寄せる側 */
    handed: 'right' as Handed,
    /** 画面の表示言語 (null は端末の言語に従う) */
    locale: null as AppLocale | null,
    translation: {
      apiKey: '',
      targetLang: 'ja',
    },
    /** 表示の設定 */
    display: {
      /** 同じ投稿の 2 回目以降のリポストを畳む */
      collapseDuplicateReposts: true,
      /** ALT (代替テキスト) のない画像を含む投稿をフィードで隠す */
      hideNoAltImages: false,
      /** いいね・リポスト・返信の数を隠す */
      hideCounts: false,
    },
    /** 機能ごとのオン / オフ */
    features: {
      /** メニューに「メッセージ」(DM) を表示する */
      chat: true,
      /** 動画の音量・ミュートを覚えて次の動画にも使う */
      rememberVideoVolume: true,
      /** 動画の ALT を表示するボタン */
      videoAlt: true,
      /** 投稿メニューの「変わらないリンクをコピー (DID 形式)」 */
      permalink: true,
      /** 検索結果の「画像・動画のみ」 */
      searchMediaFilter: true,
      /** 埋め込まれたリストのメンバー数 */
      listMemberCount: true,
      /** ブロックしてきた相手のフォロー解除ボタン */
      unfollowBlocker: true,
    },
    /** 設定の同期 (アカウントごと。キーは DID) */
    sync: {} as Record<string, SyncState>,
    /** 動画の音量 (前回の値を次の動画にも使う) */
    video: { volume: 1, muted: false },
    /** アカウントごとの設定 (キーは DID) */
    accountPrefs: {} as Record<string, Partial<AccountPrefs>>,
  }),
  getters: {
    prefsFor:
      (s) =>
      (did: string | null): AccountPrefs => {
        const p = (did && s.accountPrefs[did]) || {}
        return {
          color: p.color ?? null,
          postLangs: p.postLangs ?? [],
          push: { ...DEFAULT_PUSH, ...(p.push ?? {}) },
        }
      },
  },
  actions: {
    updateAccountPrefs(did: string | null, patch: Partial<AccountPrefs>) {
      if (!did) return
      const current = this.prefsFor(did)
      this.accountPrefs[did] = { ...current, ...patch }
    },
  },
  persist: {
    key: 'redocean-settings',
    storage: localStorage,
  },
})
