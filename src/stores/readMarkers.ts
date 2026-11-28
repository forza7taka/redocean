import { defineStore } from 'pinia'
import type { ReadMarker } from '@/lib/readMarker'

/** 覚えておくフィードの数 (古いものから消す) */
export const MAX_READ_MARKERS = 100

interface StoredMarker extends ReadMarker {
  /** 更新した時刻 (ミリ秒)。古いものを消すのに使う */
  at: number
}

/** フィードのキー (アカウントごと・フィードごと) */
export function readMarkerId(did: string, feed: { type: string; value: string }): string {
  return `${did}|${feed.type}:${feed.value}`
}

/**
 * フィードの既読位置 (TODO #64)。端末にだけ保存する。
 * 読んだ投稿が分かるため、公開される設定の同期レコードには入れない。
 */
export const useReadMarkersStore = defineStore('readMarkers', {
  state: () => ({
    markers: {} as Record<string, StoredMarker>,
  }),
  actions: {
    get(id: string): ReadMarker | null {
      const m = this.markers[id]
      return m && typeof m.key === 'string' && typeof m.sortAt === 'string' ? { key: m.key, sortAt: m.sortAt } : null
    },
    set(id: string, marker: ReadMarker) {
      this.markers[id] = { ...marker, at: Date.now() }
      const ids = Object.keys(this.markers)
      if (ids.length > MAX_READ_MARKERS) {
        ids
          .sort((a, b) => this.markers[a].at - this.markers[b].at)
          .slice(0, ids.length - MAX_READ_MARKERS)
          .forEach((old) => delete this.markers[old])
      }
    },
    clear(id: string) {
      delete this.markers[id]
    },
  },
  persist: {
    key: 'redocean-read-markers',
    storage: localStorage,
  },
})
