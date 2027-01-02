import { createRouter, createWebHistory } from 'vue-router'
import { useAccountsStore } from '@/stores/accounts'
import { bootstrap, takeOAuthCallbackHandled, takeOAuthRedirect } from '@/lib/bootstrap'
import { hasAgent, resume } from '@/lib/agent'
import { useBskyStore } from '@/stores/bsky'

const auth = { auth: true }

const routes = [
  { path: '/', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { titleKey: 'login.title' } },
  { path: '/home', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { ...auth, titleKey: 'nav.home', fab: true } },
  {
    path: '/customFeed',
    name: 'customFeed',
    component: () => import('@/views/HomeView.vue'),
    props: { all: true },
    meta: { ...auth, titleKey: 'nav.feeds', fab: true },
  },
  {
    path: '/customFeedList',
    name: 'customFeedList',
    component: () => import('@/views/FeedDiscoverView.vue'),
    meta: { ...auth, titleKey: 'feeds.discover' },
  },
  {
    path: '/customFeedSort',
    name: 'customFeedSort',
    component: () => import('@/views/FeedSortView.vue'),
    meta: { ...auth, titleKey: 'feeds.manage' },
  },
  { path: '/feed/:uri', name: 'feed', component: () => import('@/views/FeedView.vue'), meta: { ...auth, fab: true } },
  {
    path: '/popular',
    name: 'popular',
    component: () => import('@/views/FeedView.vue'),
    // app.bsky.unspecced.getPopular は廃止されたため公式の Discover フィードを表示する
    props: { uri: 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot', defaultTitle: 'Discover' },
    meta: { ...auth, titleKey: 'nav.popular', fab: true },
  },
  { path: '/thread/:uri', name: 'thread', component: () => import('@/views/ThreadView.vue'), meta: { ...auth, fab: true } },
  // スレッドの通し読み (#167)
  {
    path: '/thread/:uri/read',
    name: 'threadReader',
    component: () => import('@/views/ThreadReaderView.vue'),
    meta: { ...auth, titleKey: 'threadReader.title' },
  },
  { path: '/profile/:handle?', name: 'profile', component: () => import('@/views/ProfileView.vue'), meta: { ...auth, fab: true } },
  {
    path: '/profileEdit',
    name: 'profileEdit',
    component: () => import('@/views/ProfileEditView.vue'),
    meta: { ...auth, titleKey: 'profile.edit' },
  },
  {
    path: '/followers/:handle',
    name: 'followers',
    component: () => import('@/views/ActorListView.vue'),
    meta: { ...auth, kind: 'followers' },
  },
  { path: '/follows/:handle', name: 'follows', component: () => import('@/views/ActorListView.vue'), meta: { ...auth, kind: 'follows' } },
  {
    path: '/knownFollowers/:handle',
    name: 'knownFollowers',
    component: () => import('@/views/ActorListView.vue'),
    meta: { ...auth, kind: 'knownFollowers', titleKey: 'profile.knownFollowersTitle' },
  },
  {
    path: '/mutes',
    name: 'mutes',
    component: () => import('@/views/ActorListView.vue'),
    meta: { ...auth, kind: 'mutes', titleKey: 'nav.mutes' },
  },
  {
    path: '/blocks',
    name: 'blocks',
    component: () => import('@/views/ActorListView.vue'),
    meta: { ...auth, kind: 'blocks', titleKey: 'nav.blocks' },
  },
  {
    path: '/suggestions',
    name: 'suggestions',
    component: () => import('@/views/ActorListView.vue'),
    meta: { ...auth, kind: 'suggestions', titleKey: 'nav.suggestions' },
  },
  {
    path: '/starter-pack/:handle/:rkey',
    name: 'starterPack',
    component: () => import('@/views/StarterPackView.vue'),
    meta: { ...auth, titleKey: 'starterPack.title' },
  },
  {
    path: '/starter-pack-edit/:rkey?',
    name: 'starterPackEdit',
    component: () => import('@/views/StarterPackEditView.vue'),
    meta: { ...auth, titleKey: 'starterPack.edit' },
  },
  // スペースを使う機能 (#220 親しい友だち・#221 グループ。設定の features.closeFriends / sharedGroups でオン / オフ。オフなら画面で案内する)
  {
    path: '/friends',
    name: 'friends',
    component: () => import('@/views/FriendsView.vue'),
    meta: { ...auth, titleKey: 'spaces.friends.title' },
  },
  {
    path: '/friends/members',
    name: 'friendsMembers',
    component: () => import('@/views/FriendsMembersView.vue'),
    meta: { ...auth, titleKey: 'spaces.friends.membersTitle' },
  },
  {
    path: '/groups',
    name: 'groups',
    component: () => import('@/views/GroupsView.vue'),
    meta: { ...auth, titleKey: 'spaces.groups.title' },
  },
  { path: '/group', name: 'group', component: () => import('@/views/GroupView.vue'), meta: { ...auth, titleKey: 'spaces.groups.title' } },
  {
    path: '/spaces/join',
    name: 'spaceJoin',
    component: () => import('@/views/SpaceJoinView.vue'),
    meta: { ...auth, titleKey: 'spaces.join.title' },
  },
  { path: '/lists', name: 'lists', component: () => import('@/views/ListsView.vue'), meta: { ...auth, titleKey: 'lists.title' } },
  {
    path: '/list/:handle/:rkey',
    name: 'list',
    component: () => import('@/views/ListDetailView.vue'),
    meta: { ...auth, titleKey: 'lists.title', fab: true },
  },
  {
    path: '/bookmarks',
    name: 'bookmarks',
    component: () => import('@/views/PostListView.vue'),
    meta: { ...auth, kind: 'bookmarks', titleKey: 'nav.bookmarks', fab: true },
  },
  {
    path: '/post/:uri/quotes',
    name: 'postQuotes',
    component: () => import('@/views/PostListView.vue'),
    meta: { ...auth, kind: 'quotes', titleKey: 'post.quotes' },
  },
  {
    path: '/post/:uri/likes',
    name: 'postLikes',
    component: () => import('@/views/ActorListView.vue'),
    meta: { ...auth, kind: 'postLikes', titleKey: 'post.likedBy' },
  },
  {
    path: '/post/:uri/reposts',
    name: 'postReposts',
    component: () => import('@/views/ActorListView.vue'),
    meta: { ...auth, kind: 'postReposts', titleKey: 'post.repostedByList' },
  },
  {
    path: '/messages',
    name: 'chat',
    component: () => import('@/views/ChatListView.vue'),
    meta: { ...auth, titleKey: 'chat.title' },
  },
  {
    path: '/messages/:convoId',
    name: 'chatConvo',
    component: () => import('@/views/ChatConvoView.vue'),
    meta: { ...auth, titleKey: 'chat.title' },
  },
  {
    path: '/notification',
    name: 'notification',
    component: () => import('@/views/NotificationView.vue'),
    meta: { ...auth, titleKey: 'notification.title' },
  },
  // 複数アカウントの通知をまとめて見る (#103。設定の features.allAccountNotifications でオン / オフ)
  {
    path: '/notification/all',
    name: 'allNotifications',
    component: () => import('@/views/AllNotificationsView.vue'),
    meta: { ...auth, titleKey: 'multiAccount.notifications.title' },
  },
  { path: '/deck', name: 'deck', component: () => import('@/views/DeckView.vue'), meta: { ...auth, titleKey: 'deck.title', fab: true } },
  { path: '/search', name: 'search', component: () => import('@/views/SearchView.vue'), meta: { ...auth, titleKey: 'search.title' } },
  // 外部サイトから開くリンク (設定の features.intentLinks でオン / オフ)
  {
    path: '/intent/follow',
    name: 'intentFollow',
    component: () => import('@/views/IntentView.vue'),
    meta: { ...auth, intent: 'follow', titleKey: 'feedsPlus.intentFollowTitle' },
  },
  {
    path: '/intent/compose',
    name: 'intentCompose',
    component: () => import('@/views/IntentView.vue'),
    meta: { ...auth, intent: 'compose', titleKey: 'compose.title.post' },
  },
  { path: '/post', name: 'post', component: () => import('@/views/ComposeView.vue'), meta: { ...auth, titleKey: 'compose.title.post' } },
  {
    path: '/reply/:uri',
    name: 'reply',
    component: () => import('@/views/ComposeView.vue'),
    meta: { ...auth, titleKey: 'compose.title.reply' },
  },
  {
    path: '/quoteRepost/:uri',
    name: 'quote',
    component: () => import('@/views/ComposeView.vue'),
    meta: { ...auth, titleKey: 'compose.title.quote' },
  },
  {
    path: '/reportPost/:uri',
    name: 'reportPost',
    component: () => import('@/views/ReportView.vue'),
    meta: { ...auth, titleKey: 'report.titlePost' },
  },
  {
    path: '/reportUser/:handle',
    name: 'reportUser',
    component: () => import('@/views/ReportView.vue'),
    meta: { ...auth, titleKey: 'report.titleUser' },
  },
  {
    path: '/reportMessage/:did/:convoId/:messageId',
    name: 'reportMessage',
    component: () => import('@/views/ReportView.vue'),
    meta: { ...auth, titleKey: 'report.titleMessage' },
  },
  { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { titleKey: 'settings.title' } },
  {
    path: '/settings/moderation',
    name: 'moderationSettings',
    component: () => import('@/views/ModerationSettingsView.vue'),
    meta: { ...auth, titleKey: 'settings.moderation' },
  },
  {
    path: '/settings/mutedWords',
    name: 'mutedWords',
    component: () => import('@/views/MutedWordsView.vue'),
    meta: { ...auth, titleKey: 'settings.mutedWords' },
  },
  {
    path: '/labeler/:did',
    name: 'labeler',
    component: () => import('@/views/LabelerView.vue'),
    meta: { ...auth, titleKey: 'moderationPlus.labeler' },
  },
  {
    path: '/settings/softMutes',
    name: 'softMutes',
    component: () => import('@/views/SoftMutesView.vue'),
    meta: { ...auth, titleKey: 'moderationPlus.manageTitle' },
  },
  // 旧「設定の同期」(Parse Server) 画面は廃止。設定画面へ案内する
  { path: '/sync', redirect: { name: 'settings', hash: '#settings-sync' } },
  { path: '/about', name: 'about', component: () => import('@/views/AboutView.vue'), meta: { titleKey: 'nav.about' } },
  {
    path: '/privacypolicy',
    name: 'privacypolicy',
    component: () => import('@/views/PrivacyPolicyView.vue'),
    meta: { titleKey: 'nav.privacy' },
  },

  // 旧 URL との互換
  { path: '/timeline/:uri?', redirect: { name: 'home' } },
  { path: '/likes/:handle?', redirect: { name: 'profile' } },
  { path: '/editPost/:uri', redirect: { name: 'post' } },
  { path: '/inviteCodes', redirect: { name: 'settings' } },
  { path: '/dsescription', redirect: { name: 'about' } },
  { path: '/accountSetting/:did?/:handle?', redirect: { name: 'settings' } },
  { path: '/accountSettingsPush/:did?/:handle?', redirect: { name: 'settings' } },
  { path: '/accountSettingsFilter/:did?/:handle?', redirect: { name: 'moderationSettings' } },
  { path: '/accountSettingsMuteWords/:did?/:handle?', redirect: { name: 'mutedWords' } },

  { path: '/:pathMatch(.*)*', name: 'notFound', component: () => import('@/views/NotFoundView.vue'), meta: { titleKey: 'notFound.title' } },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 }
  },
})

let initialNavigation = true

router.beforeEach(async (to) => {
  const isInitial = initialNavigation
  initialNavigation = false
  // 保存済みセッションの再開とサーバ設定の読み込みを最初の遷移前に済ませる
  await bootstrap()
  const accounts = useAccountsStore()
  // OAuth の戻り (#code= / #error=) を処理した直後は、URL からそれを取り除き、
  // ログインできていればログイン前に開こうとしていた画面へ移る
  const afterOAuth = takeOAuthRedirect()
  if (takeOAuthCallbackHandled()) {
    if (afterOAuth && accounts.isLoggedIn) {
      const u = new URL(afterOAuth, window.location.origin)
      return { path: u.pathname, query: Object.fromEntries(u.searchParams), hash: '', replace: true }
    }
    return { path: to.path, query: to.query, hash: '', replace: true }
  }
  // 起動時のセッション再開が (オフライン等で) 失敗していた場合はここで再試行する
  if (to.meta.auth && accounts.isLoggedIn && !hasAgent()) {
    try {
      await resume(accounts.activeDid)
    } catch {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
  }
  // preferences が未取得だとモデレーション (ラベル・ミュートワード) が効かないため、取得できるまで再試行する
  const bsky = useBskyStore()
  if (to.meta.auth && accounts.isLoggedIn && hasAgent() && !bsky.prefs) {
    await bsky.loadPreferences().catch((e: unknown) => console.warn('Failed to load preferences', e))
  }
  if (to.meta.auth && !accounts.isLoggedIn) {
    return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined }
  }
  // アプリ起動直後にログイン済みならホームを開く (アカウント管理は明示的に / を開いた場合のみ)
  if (isInitial && to.name === 'login' && accounts.isLoggedIn && !to.query.redirect) {
    return { name: 'home' }
  }
  return true
})

export default router
