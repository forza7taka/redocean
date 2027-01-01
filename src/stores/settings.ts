import { defineStore } from 'pinia'
import type { AccountPrefs, AppLocale, Handed, PushPrefs } from '@/types'
import type { DeckColumn } from '@/lib/deck'
import { createMergingStorage } from '@/lib/mergingStorage'
import { withNote } from '@/lib/profileNotes'
import { migrateLegacyHiddenReposters } from '@/stores/hiddenReposters'
import type { ProfileNotes } from '@/lib/profileNotes'

export interface SyncState {
  /** Bluesky のアカウントに設定を保存して、他の端末と同期する */
  enabled: boolean
  /** 最後に保存 / 読み込みした設定の更新日時 (同期レコードの updatedAt) */
  syncedAt: string | null
}

/** 期限付きミュートの解除予定 */
export interface MuteExpiryEntry {
  /** 解除する日時 (ISO 8601) */
  until: string
  handle: string
}

/** 期限付きブロックの解除予定 (#107)。uri は自分の app.bsky.graph.block レコード */
export interface BlockExpiryEntry extends MuteExpiryEntry {
  uri: string
}

/** 弱いミュートの相手 (一覧の表示用にハンドルなども持つ) */
export interface SoftMuteEntry {
  did: string
  handle: string
  displayName?: string
  avatar?: string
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

const settingsStorage = createMergingStorage(localStorage)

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
      /** プロフィールのフォロワー数・フォロー数・投稿数を隠す (#163) */
      hideProfileCounts: false,
      /** 新着を自動で先頭に差し込まず、読んでいた位置を保つ (「新しい投稿」ボタンで表示する) */
      keepScrollOnNew: false,
      /** Following・リストで前回読んだ位置に「ここまで読みました」を表示し、「前回の続きから」で戻れるようにする */
      markLastRead: false,
      /** 既読の投稿まで来たら自動の読み込みを止める (markLastRead がオンのとき) */
      stopAtLastRead: false,
      /** プロフィールのメディア・動画タブをグリッドで表示する (features.mediaGrid がオンのとき。オフは一覧) */
      mediaGridView: true,
    },
    /** 機能ごとのオン / オフ */
    features: {
      /** ブックマーク */
      bookmarks: true,
      /** 下書き (投稿画面) */
      drafts: true,
      /** 投稿画面の「返信・引用の設定」(オフでも Bluesky の既定設定は適用する) */
      interactionSettings: true,
      /** スレッドの通知ミュート */
      threadMute: true,
      /** プロフィールへの固定 */
      pinPost: true,
      /** いいね・リポスト・引用の一覧 */
      engagementLists: true,
      /** 投稿の翻訳 (API キーも必要) */
      translation: true,
      /** 検索画面のトレンド */
      trends: true,
      /** メニューの「話題」(Discover) */
      popular: true,
      /** メニューの「おすすめユーザー」 */
      suggestions: true,
      /** プロフィールの「フォロー中の○○さんがフォロー」 */
      knownFollowers: true,
      /** 新着投稿の通知の購読 (プロフィールのベル) */
      activitySubscription: true,
      /** スターターパック (プロフィールのタブ・作成) */
      starterPacks: true,
      /** メニューに「メッセージ」(DM) を表示する */
      chat: true,
      /** DM で、フォローしていない相手が送った画像・動画入りの埋め込みを隠し、ボタンで表示する */
      chatEmbedGuard: true,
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
      /** 無限スクロール (下までスクロールしたら続きを自動で読み込む。オフでは「さらに読み込む」ボタン) */
      infiniteScroll: true,
      /** 保存したフィードをまとめた「全部入り」フィード (ホーム・フィードのタブ) */
      mergedFeed: true,
      /** ハッシュタグ・検索語をホームのタブに追加する */
      searchTabs: true,
      /** 検索画面の「詳細検索」(from:・since:・lang: などの入力補助) */
      searchBuilder: true,
      /** 外部サイトから開くリンク (/intent/follow・/intent/compose) */
      intentLinks: true,
      /** リスト (作成・管理・リストのタイムライン・ミュート / ブロックリストの購読・プロフィールからの追加) */
      lists: true,
      /** ラベラー (モデレーションサービス) の購読・ラベルごとの設定 */
      labelers: true,
      /** 期限付きミュート (オフにすると期限での自動解除も止まる) */
      timedMute: true,
      /** 弱いミュート (フィードだけ隠し、返信・通知は残す。端末に保存) */
      softMute: true,
      /** 通知の画面の種類のタブ (すべて・返信と引用・メンション・フォロー・新着投稿) */
      notificationFilter: true,
      /** ドメインのミュート (特定のサイトへのリンクを含む投稿をフィードで隠す。端末に保存) */
      domainMute: true,
      /** マルチカラム (デッキ) 表示 (メニューの「デッキ」) */
      deck: true,
      /** 上限以下の JPEG / PNG は再圧縮せずに送る (画質と PNG の透過を保つ。位置情報などは取り除く) */
      keepOriginalImage: true,
      /** 動画・GIF の投稿 (動画サービス video.bsky.app を使う) */
      videoUpload: true,
      /** 予約投稿 (この端末に保存し、タブを開いている間に投稿する) */
      scheduledPosts: true,
      /** 投稿・DM の入力欄で「:」に続けて打つと絵文字の候補を出す (例: :smile・:わら) */
      emojiAutocomplete: true,
      /** 投稿メニューの「動画をダウンロード」(投稿者の PDS から元の mp4 を取得する) */
      videoDownload: true,
      /** 本文中のコード (``` と `) の表示とシンタックスハイライト */
      codeHighlight: true,
      /** 投稿者が自分で付けたラベル (自己ラベル) を常に表示する */
      selfLabels: true,
      /** スレッドの返信の折りたたみ */
      collapseReplies: true,
      /** プロフィールのメディア・動画タブのグリッド表示 (一覧との切り替え) */
      mediaGrid: true,
      /** プロフィールへの自分用メモ (この端末だけに保存し、同期しない) */
      profileNotes: true,
      /** キーボードショートカット (j/k で移動、l いいね など。? で一覧) */
      keyboardShortcuts: true,
      /** プロフィールのリンク (app.bsky.actor.link) の編集 (プロフィール編集画面) */
      profileLinks: true,
      /** 年齢確認 (Age Assurance) の状態の確認と開始 (設定画面。国・地域は状態の計算のために Bluesky に送る) */
      ageAssurance: true,
      /** 記事リンクカードに公開日・読了時間・配信元・書き手を表示する (AppView が返すときだけ) */
      externalDetails: true,
      /** スレッド画面の「先頭の投稿へ」ボタン (親投稿があるとき) */
      threadTopButton: true,
      /** 投稿画面で、画像・動画に内容ラベル (成人向け・刺激の強いメディア) を付ける */
      composeLabels: true,
      /** 画像・動画にラベルを付けていないときに、付け忘れの注意を出す (投稿は止めない) */
      composeLabelReminder: true,
      /** 投稿タグ (本文の外に付けるタグ、最大 8 個) の付与と、投稿に付いたタグの表示 */
      postTags: true,
      /** 画像の埋め込み情報 (Exif の ImageDescription など) を ALT の候補として示す (自動では入れない) */
      altFromMetadata: true,
      /** 5〜10 枚の画像投稿 (app.bsky.embed.gallery。オフでは従来どおり 4 枚まで) */
      galleryPost: true,
      /** スレッドを続けて書いて一度に投稿する (投稿画面の「スレッドに追加」) */
      threadCompose: true,
      /** プロフィールに登録日 (getProfile の createdAt。年と月) を表示する */
      profileJoinedDate: true,
      /** プロフィール編集画面の自己ラベル (自分のアカウントを成人向けと申告する。app.bsky.actor.profile の labels) */
      profileSelfLabels: true,
      /** 期限付きブロック (オフにすると期限での自動解除も止まる) */
      timedBlock: true,
      /** 通知の画面から、通知の相手をそのままミュート・ブロックする */
      notificationBlock: true,
      /** メンバーに入れられたスターターパックの公開の表示から、自分を外してもらう (app.bsky.graph.referencelistoptout) */
      starterPackOptOut: true,
      /** 同じ投稿へのいいね・リポスト (via-repost を含む) の通知を 1 件にまとめる (通知の画面とデッキの通知の列。#114) */
      notificationGroup: true,
      /** 通知の画面の「フォロー中の人だけ」のスイッチ (#114) */
      notificationFollowingOnly: true,
      /** リスト・カスタムフィードでリポスト・引用を隠す切り替え (Bluesky の feedViewPref) と、人ごとにリポストを隠す (端末に保存) (#104) */
      repostFilter: true,
      /** スレッドの通し読み (作者の連投だけを 1 つの文章として読む。スレッド画面の入口) (#167) */
      threadReader: true,
      /** ホーム・「すべて」タブを端末側で絞り込む (画像だけ・リンクだけ・たまに投稿する人だけ。#172) */
      feedFilter: true,
      /** 投稿画面で、投稿するアカウントを選ぶ (表示中のアカウントは切り替えない。ログイン中のアカウントが 2 つ以上のとき) */
      composeAsAccount: true,
      /** 投稿のメニューから、ほかのログイン中のアカウントでいいね・リポストする (表示中のアカウントは切り替えない) */
      actAsOtherAccount: true,
      /** ログイン中の全アカウントの通知をまとめて見る (通知の画面の「すべてのアカウント」。アカウントごとの未読の数も出す) */
      allAccountNotifications: true,
      /** 本文のハッシュタグを押したときのメニュー (このタグの投稿を検索・このタグで投稿・タグをコピー)。オフでは検索へ移るだけ (#249) */
      hashtagMenu: true,
      // ---- スペース (権限付きのデータ。試験的で、使えなくなることがある。#217〜#221) ----
      // どれも既定はオフ。オンにすると、Bluesky の画面でスペースの権限に同意し直す必要がある
      /** 設定の同期を、自分だけのスペースにも保存する (公開のレコードにも保存し続ける。ユーザーの判断。#217) */
      spaceSync: false,
      /** 端末だけのデータ (ミュートしたドメイン・メモ・既読位置など) をスペースで同期する (#218) */
      spaceDeviceSync: false,
      /** 非公開のブックマーク (フォルダ・メモ付き。自分だけのスペースに保存) (#219) */
      privateBookmarks: false,
      /** 親しい友だちだけに見せる投稿 (メンバー制のスペース) (#220) */
      closeFriends: false,
      /** 共同で作るリスト・招待制の掲示板 (メンバー制のスペース) (#221) */
      sharedGroups: false,
    },
    /** ホームのタブに追加した検索語 (ハッシュタグは「#タグ」) */
    searchTabs: [] as string[],
    /** 設定の同期 (アカウントごと。キーは DID) */
    sync: {} as Record<string, SyncState>,
    /** 動画の音量 (前回の値を次の動画にも使う) */
    video: { volume: 1, muted: false },
    /**
     * 期限付きミュートの解除予定 (アカウントの DID → 相手の DID → 解除予定)。
     * 端末にだけ保存する (同期レコードは公開されるため入れない)
     */
    muteExpiry: {} as Record<string, Record<string, MuteExpiryEntry>>,
    /**
     * 期限付きブロックの解除予定 (アカウントの DID → 相手の DID → 解除予定)。
     * 端末にだけ保存する (同期レコードは公開されるため入れない)
     */
    blockExpiry: {} as Record<string, Record<string, BlockExpiryEntry>>,
    /** 弱いミュートの相手 (アカウントの DID → 相手)。端末にだけ保存する */
    softMutes: {} as Record<string, SoftMuteEntry[]>,
    /** ミュートしたドメイン (アカウントの DID → ドメイン名)。端末にだけ保存する (#193) */
    mutedDomains: {} as Record<string, string[]>,
    /** アカウントごとの設定 (キーは DID) */
    accountPrefs: {} as Record<string, Partial<AccountPrefs>>,
    /** デッキ表示の列 (アカウントごと。キーは DID)。検索語などを含むため設定の同期には含めない */
    deck: {} as Record<string, DeckColumn[]>,
    /**
     * プロフィールへの自分用メモ (自分の DID → 相手の DID → メモ)。
     * 非公開のため、設定の同期 (公開レコード) やファイルの書き出しには含めない。
     */
    profileNotes: {} as ProfileNotes,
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
    /** 自分用メモを保存する (空文字なら消す) */
    setProfileNote(owner: string | null, target: string, text: string) {
      if (!owner) return
      this.profileNotes = withNote(this.profileNotes, owner, target, text)
    },
  },
  persist: {
    key: 'redocean-settings',
    // ほかのタブで変えた設定を、このタブの古い内容で消さない (#213)
    storage: settingsStorage,
    // 以前ここに保存していたリポストを隠す相手 (#104) は redocean-hidden-reposters に移す
    beforeHydrate: () => migrateLegacyHiddenReposters(),
    afterHydrate: ({ store }) => settingsStorage.loaded(store.$state),
    omit: ['hiddenReposters'],
  },
})

export type FeatureKey = keyof ReturnType<typeof useSettingsStore>['features']
/**
 * アプリ版 (Android・iOS) では効かないため、設定の一覧に出さない機能 (#147)。
 * intentLinks: 外部サイトの /intent/ のリンクはブラウザで開き、アプリには来ない (アプリは https のリンクを受け取らない)。
 */
export const BROWSER_ONLY_FEATURES: readonly FeatureKey[] = ['intentLinks']

/** 設定の一覧に出す機能のまとまり。アプリ版ではブラウザ版だけの機能を除き、空になったまとまりも出さない */
export function visibleFeatureGroups<G extends { keys: FeatureKey[] }>(groups: readonly G[], nativeApp: boolean): G[] {
  if (!nativeApp) return [...groups]
  return groups.map((g) => ({ ...g, keys: g.keys.filter((k) => !BROWSER_ONLY_FEATURES.includes(k)) })).filter((g) => g.keys.length > 0)
}

/** 機能のオン / オフ (基本機能以外)。画面ではまとまりごとに並べる */
export const FEATURE_GROUPS: { label: string; keys: FeatureKey[] }[] = [
  {
    label: 'post',
    keys: [
      'bookmarks',
      'drafts',
      'interactionSettings',
      'threadMute',
      'pinPost',
      'engagementLists',
      'translation',
      'permalink',
      'keepOriginalImage',
      'scheduledPosts',
      'emojiAutocomplete',
      'composeLabels',
      'composeLabelReminder',
      'postTags',
      'altFromMetadata',
      'galleryPost',
      'threadCompose',
      'composeAsAccount',
      'actAsOtherAccount',
    ],
  },
  {
    label: 'browse',
    keys: [
      'trends',
      'popular',
      'suggestions',
      'searchMediaFilter',
      'listMemberCount',
      'infiniteScroll',
      'mergedFeed',
      'searchTabs',
      'searchBuilder',
      'intentLinks',
      'deck',
      'codeHighlight',
      'selfLabels',
      'collapseReplies',
      'keyboardShortcuts',
      'externalDetails',
      'threadTopButton',
      'notificationFilter',
      'notificationGroup',
      'notificationFollowingOnly',
      'repostFilter',
      'threadReader',
      'feedFilter',
      'allAccountNotifications',
      'hashtagMenu',
    ],
  },
  {
    label: 'profile',
    keys: [
      'knownFollowers',
      'activitySubscription',
      'starterPacks',
      'unfollowBlocker',
      'mediaGrid',
      'profileNotes',
      'profileLinks',
      'profileJoinedDate',
      'profileSelfLabels',
      'starterPackOptOut',
    ],
  },
  { label: 'chat', keys: ['chat', 'chatEmbedGuard'] },
  {
    label: 'moderation',
    keys: ['lists', 'labelers', 'timedMute', 'softMute', 'domainMute', 'ageAssurance', 'timedBlock', 'notificationBlock'],
  },
  { label: 'video', keys: ['rememberVideoVolume', 'videoAlt', 'videoUpload', 'videoDownload'] },
  { label: 'spaces', keys: ['spaceSync', 'spaceDeviceSync', 'privateBookmarks', 'closeFriends', 'sharedGroups'] },
]

/** スペースを使う機能 (#217〜#221)。どれかがオンなら、OAuth のログインでスペースの権限も求める */
export const SPACE_FEATURES: readonly FeatureKey[] = ['spaceSync', 'spaceDeviceSync', 'privateBookmarks', 'closeFriends', 'sharedGroups']
