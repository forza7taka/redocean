import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import { useAgent } from '@/lib/agent'

/**
 * サーバ側 (Bluesky の preferences) から取得する設定と、
 * モデレーション判定 (moderatePost 等) に必要な情報を保持する。
 */
export const useBskyStore = defineStore('bsky', {
  state: () => ({
    /** @type {import('@atproto/api').BskyPreferences | null} */
    prefs: null,
    labelDefs: {},
    userDid: null,
    unreadCount: 0,
  }),
  getters: {
    moderationOpts: (s) =>
      s.prefs
        ? {
            userDid: s.userDid,
            prefs: s.prefs.moderationPrefs,
            labelDefs: s.labelDefs,
          }
        : null,
    savedFeeds: (s) => s.prefs?.savedFeeds ?? [],
    pinnedFeeds: (s) => (s.prefs?.savedFeeds ?? []).filter((f) => f.pinned),
    homeFeedViewPrefs: (s) =>
      s.prefs?.feedViewPrefs?.home ?? { hideReplies: false, hideRepliesByUnfollowed: true, hideReposts: false, hideQuotePosts: false },
  },
  actions: {
    async loadPreferences() {
      const agent = useAgent()
      const prefs = await agent.getPreferences()
      // 購読中のラベラーをリクエストヘッダーに反映し、ラベル定義を取得する
      agent.configureLabelers(prefs.moderationPrefs.labelers.map((l) => l.did))
      const labelDefs = await agent.getLabelDefinitions(prefs).catch(() => ({}))
      this.prefs = markRaw(prefs)
      this.labelDefs = markRaw(labelDefs)
      this.userDid = agent.session?.did ?? null
    },
    reset() {
      this.prefs = null
      this.labelDefs = {}
      this.userDid = null
      this.unreadCount = 0
    },
    async refreshUnreadCount() {
      const agent = useAgent()
      const { data } = await agent.app.bsky.notification.getUnreadCount()
      this.unreadCount = data.count
      return data.count
    },
  },
})
