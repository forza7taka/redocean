import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import type { BskyPreferences, InterpretedLabelValueDefinition, ModerationOpts } from '@atproto/api'
import { useAgent } from '@/lib/agent'
import type { SavedFeed } from '@/types'

const DEFAULT_HOME_VIEW_PREFS = { hideReplies: false, hideRepliesByUnfollowed: true, hideReposts: false, hideQuotePosts: false }

/**
 * サーバ側 (Bluesky の preferences) から取得する設定と、
 * モデレーション判定 (moderatePost 等) に必要な情報を保持する。
 */
export const useBskyStore = defineStore('bsky', {
  state: () => ({
    prefs: null as BskyPreferences | null,
    labelDefs: {} as Record<string, InterpretedLabelValueDefinition[]>,
    userDid: null as string | null,
    unreadCount: 0,
  }),
  getters: {
    moderationOpts: (s): ModerationOpts | null =>
      s.prefs
        ? {
            userDid: s.userDid ?? undefined,
            prefs: s.prefs.moderationPrefs,
            labelDefs: s.labelDefs,
          }
        : null,
    savedFeeds: (s): SavedFeed[] => s.prefs?.savedFeeds ?? [],
    pinnedFeeds: (s): SavedFeed[] => (s.prefs?.savedFeeds ?? []).filter((f) => f.pinned),
    homeFeedViewPrefs: (s) => s.prefs?.feedViewPrefs?.home ?? DEFAULT_HOME_VIEW_PREFS,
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
