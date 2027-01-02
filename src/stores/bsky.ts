import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import { BSKY_LABELER_DID, DEFAULT_LABEL_SETTINGS } from '@atproto/api'
import type { Agent, BskyPreferences, InterpretedLabelValueDefinition, ModerationOpts } from '@atproto/api'
import { useAgent } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import { isChatPermissionError, useChatAgent } from '@/lib/chat'
import type { SavedFeed } from '@/types'

export interface LoadedPreferences {
  prefs: BskyPreferences
  labelDefs: Record<string, InterpretedLabelValueDefinition[]>
  userDid: string | null
}

/** 指定した Agent の preferences とラベル定義を取得する (ストアは変更しない) */
export async function fetchPreferences(agent: Agent): Promise<LoadedPreferences> {
  const prefs = await agent.getPreferences()
  // 購読中のラベラーをリクエストヘッダーに反映し、ラベル定義を取得する
  agent.configureLabelers(prefs.moderationPrefs.labelers.map((l) => l.did))
  const labelDefs = await agent.getLabelDefinitions(prefs).catch(() => ({}))
  return { prefs, labelDefs, userDid: agent.did ?? null }
}

/** 設定を読めていないときの判定。SDK の初めの値と同じで、成人向けは隠す (#292) */
export function defaultModerationOpts(userDid?: string): ModerationOpts {
  return {
    userDid,
    prefs: {
      adultContentEnabled: false,
      labels: { ...DEFAULT_LABEL_SETTINGS },
      labelers: [{ did: BSKY_LABELER_DID, labels: {} }],
      mutedWords: [],
      hiddenPosts: [],
    },
    labelDefs: {},
  }
}

/** ほかのアカウントの設定を読めないときの判定。表示中のアカウントのミュートなどは使い、成人向けは必ず隠す (#292) */
export function fallbackModerationOpts(opts: ModerationOpts, userDid: string): ModerationOpts {
  return { ...opts, userDid, prefs: { ...opts.prefs, adultContentEnabled: false } }
}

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
    /** 未読のある DM の会話数 (承認済み) */
    chatUnread: 0,
    /** DM が使えない (アプリパスワードに DM の権限がない等) */
    chatUnavailable: false,
  }),
  getters: {
    moderationOpts: (s): ModerationOpts =>
      s.prefs
        ? {
            userDid: s.userDid ?? undefined,
            prefs: s.prefs.moderationPrefs,
            labelDefs: s.labelDefs,
          }
        : // userDid がないと、SDK はログアウト中とみなして「ログアウト中の人に見せない」投稿まで隠す
          defaultModerationOpts(s.userDid ?? useAccountsStore().activeDid ?? undefined),
    savedFeeds: (s): SavedFeed[] => s.prefs?.savedFeeds ?? [],
    pinnedFeeds: (s): SavedFeed[] => (s.prefs?.savedFeeds ?? []).filter((f) => f.pinned),
    homeFeedViewPrefs: (s) => s.prefs?.feedViewPrefs?.home ?? DEFAULT_HOME_VIEW_PREFS,
  },
  actions: {
    async loadPreferences() {
      this.apply(await fetchPreferences(useAgent()))
    },
    apply(loaded: LoadedPreferences) {
      this.prefs = markRaw(loaded.prefs)
      this.labelDefs = markRaw(loaded.labelDefs)
      this.userDid = loaded.userDid
    },
    reset() {
      this.prefs = null
      this.labelDefs = {}
      this.userDid = null
      this.unreadCount = 0
      this.chatUnread = 0
      this.chatUnavailable = false
    },
    async refreshChatUnread() {
      if (this.chatUnavailable) return
      try {
        const { data } = await useChatAgent().chat.bsky.convo.getUnreadCounts({ includeGroupChats: true })
        this.chatUnread = data.unreadAcceptedConvos
      } catch (e) {
        if (isChatPermissionError(e)) this.chatUnavailable = true
      }
    },
    async refreshUnreadCount() {
      const agent = useAgent()
      const { data } = await agent.app.bsky.notification.getUnreadCount()
      this.unreadCount = data.count
      return data.count
    },
  },
})
