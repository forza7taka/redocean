import { defineStore } from 'pinia'

/** カテゴリごとの同期の状態 (#218) */
export interface DeviceSyncMeta {
  /** 最後にサーバーと一致させた内容のハッシュ ('pending' は保存に失敗したなどで、まだ一致していない) */
  hash: string
  /** そのときのサーバーのレコードの updatedAt (サーバーにないときは null) */
  remoteAt: string | null
  /** 一致させたあと、この端末で変えた日時 (変えていなければ null)。同時に変えたときの後勝ちに使う */
  changedAt: string | null
}

/**
 * 端末だけのデータをスペースで同期するときの状態 (#218)。
 * 中身 (ミュートしたドメインなど) は持たず、ハッシュと日時だけを、この端末に保存する。
 */
export const useDeviceSyncStore = defineStore('deviceSync', {
  state: () => ({
    /** アカウントの DID → カテゴリ → 状態 */
    meta: {} as Record<string, Record<string, DeviceSyncMeta>>,
    /** アカウントの DID → 最後に同期した日時 */
    syncedAt: {} as Record<string, string>,
  }),
  persist: {
    key: 'redocean-device-sync',
    storage: localStorage,
  },
})
