<template>
  <div class="page">
    <PageHeader :title="$t('notification.title')" :back="false">
      <!-- 複数アカウントの通知をまとめて見る (#103)。ログイン中のアカウントが 2 つ以上のときだけ -->
      <template v-if="showAllAccounts" #actions>
        <v-btn v-if="smAndUp" variant="text" prepend-icon="mdi-account-multiple-outline" :to="{ name: 'allNotifications' }">
          {{ $t('multiAccount.notifications.open') }}
        </v-btn>
        <v-btn
          v-else
          variant="text"
          icon="mdi-account-multiple-outline"
          :to="{ name: 'allNotifications' }"
          :aria-label="$t('multiAccount.notifications.open')"
        />
      </template>
    </PageHeader>
    <!-- 種類で絞り込むタブ (#126) -->
    <v-tabs
      v-if="settings.features.notificationFilter"
      v-model="filterTab"
      :show-arrows="mdAndUp"
      class="notification__tabs"
      :aria-label="$t('notification.filtersLabel')"
    >
      <v-tab v-for="key in NOTIFICATION_FILTER_KEYS" :key="key" :value="key">{{ $t(`notification.filters.${key}`) }}</v-tab>
    </v-tabs>
    <template v-for="n in visible" :key="n.uri">
      <PostItem
        v-if="isPostReason(n.reason) && posts[n.uri]"
        :post="posts[n.uri]"
        :class="{ 'notification--unread': isUnread(n) }"
        hide-filtered
        :author-actions="settings.features.notificationBlock"
        @author-hidden="hide"
      />
      <div v-else class="notification" :class="{ 'notification--unread': isUnread(n) }">
        <v-icon :icon="iconOf(n.reason)" :color="colorOf(n.reason)" class="notification__icon" />
        <div class="notification__body">
          <UserAvatar :profile="n.author" :size="32" />
          <p class="notification__text">
            <router-link :to="profileRoute(n.author.handle)" class="font-weight-bold">{{
              n.author.displayName || n.author.handle
            }}</router-link>
            {{ textOf(n.reason) }}
            <span class="text-medium-emphasis">
              ·
              <time :datetime="n.indexedAt" :title="formatFullDate(n.indexedAt, locale)">{{ formatDate(n.indexedAt, locale) }}</time></span
            >
          </p>
          <router-link v-if="n.reasonSubject && posts[n.reasonSubject]" :to="threadRoute(n.reasonSubject)" class="notification__subject">
            {{ recordOf(posts[n.reasonSubject])?.text || $t('notification.yourPost') }}
          </router-link>
        </div>
        <!-- 通知の相手をその場でミュート・ブロック (#109) -->
        <template v-if="settings.features.notificationBlock && n.author.did !== accounts.activeDid">
          <v-menu>
            <template #activator="{ props: menuProps }">
              <v-btn
                v-bind="menuProps"
                icon="mdi-dots-horizontal"
                size="small"
                variant="text"
                class="notification__menu"
                :aria-label="$t('smallProfile.notification.actions', { name: n.author.displayName || n.author.handle })"
              />
            </template>
            <v-list density="compact">
              <v-list-item prepend-icon="mdi-volume-off" :title="$t('profile.mute')" @click="moderation[n.uri]?.mute()" />
              <v-list-item prepend-icon="mdi-account-cancel" :title="$t('profile.block')" @click="moderation[n.uri]?.block()" />
            </v-list>
          </v-menu>
          <AuthorModeration :ref="(el) => setModeration(n.uri, el)" :author="n.author" @hidden="hide" />
        </template>
      </div>
    </template>
    <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="items.length === 0" @load="loadMore" />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import PostItem from '@/components/post/PostItem.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { formatDate, formatFullDate } from '@/lib/format'
import { profileRoute, threadRoute } from '@/lib/uri'
import { useBskyStore } from '@/stores/bsky'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { filterByReason, NOTIFICATION_FILTERS, NOTIFICATION_FILTER_KEYS, visibleNotifications } from '@/lib/notificationItems'
import type { NotificationFilter } from '@/lib/notificationItems'
import AuthorModeration from '@/components/common/AuthorModeration.vue'
import type { Notification, PostView } from '@/types'
import { recordOf } from '@/lib/post'
import { hasMultipleAccounts } from '@/lib/multiAccount'

const { t, locale } = useI18n()
// スマートフォンでは矢印を出さず、タブを横にスワイプする (プロフィールのタブと同じ)
const { mdAndUp, smAndUp } = useDisplay()
const bsky = useBskyStore()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const showAllAccounts = computed(() => settings.features.allAccountNotifications && hasMultipleAccounts(accounts.accounts))
/** URI -> postView */
const posts = reactive<Record<string, PostView>>({})

const POST_REASONS = ['reply', 'mention', 'quote', 'subscribed-post']
const isPostReason = (reason: string) => POST_REASONS.includes(reason)

const ICONS: Record<string, string> = {
  like: 'mdi-heart',
  'like-via-repost': 'mdi-heart',
  repost: 'mdi-repeat',
  'repost-via-repost': 'mdi-repeat',
  follow: 'mdi-account-plus',
  'starterpack-joined': 'mdi-account-group',
  verified: 'mdi-check-decagram',
  unverified: 'mdi-alert-decagram-outline',
}
const iconOf = (reason: string) => ICONS[reason] ?? 'mdi-bell-outline'
const colorOf = (reason: string) => (reason.startsWith('like') ? 'error' : reason.startsWith('repost') ? 'success' : 'primary')
const textOf = (reason: string) => {
  const key = `notification.reasons.${reason}`
  const text = t(key)
  return text === key ? t('notification.reasons.other') : text
}

// 通知対象の投稿を getPosts でまとめて取得する (25 件ずつ)
async function hydrate(list: Notification[]) {
  const uris = new Set<string>()
  for (const n of list) {
    if (isPostReason(n.reason)) uris.add(n.uri)
    else if (n.reasonSubject?.includes('/app.bsky.feed.post/')) uris.add(n.reasonSubject)
  }
  const missing = [...uris].filter((u) => !posts[u])
  for (let i = 0; i < missing.length; i += 25) {
    const { data } = await useAgent().getPosts({ uris: missing.slice(i, i + 25) })
    data.posts.forEach((p) => (posts[p.uri] = p))
  }
}

/** 種類のタブ (#126)。機能がオフのときは常にすべて */
const filterTab = ref<NotificationFilter>('all')
const filter = computed<NotificationFilter>(() => (settings.features.notificationFilter ? filterTab.value : 'all'))
/** この画面で未読として読んだ通知 (既読にしたあとも色を残す) */
const unreadUris = reactive(new Set<string>())
const isUnread = (n: Notification) => !n.isRead || unreadUris.has(n.uri)

const { items, loading, done, error, loadMore, reset } = useFeed<Notification>(
  async (cursor) => {
    const current = filter.value
    const reasons = NOTIFICATION_FILTERS[current]
    // サーバが絞らずに返し、1 ページが空になったときは続きを読む (空のページで終わりと判定されないよう、数ページまで。
    // 公式の AppView は reasons で絞るので、ふつうは 1 回で済む。5 ページ続けて空なら、その先は読まない)
    const agent = useAgent()
    let next = cursor
    let list: Notification[] = []
    for (let i = 0; i < 5; i++) {
      const { data } = await agent.listNotifications({ cursor: next, limit: 40, ...(reasons ? { reasons: [...reasons] } : {}) })
      list = filterByReason(data.notifications, current)
      next = data.cursor
      // タブを切り替えたら、古いタブの続きは読まない (結果は useFeed が捨てる)
      if (list.length > 0 || !next || filter.value !== current) break
    }
    // 開いたあとに既読にしても、タブを切り替えて読み直したときに未読の色を残す
    for (const n of list) if (!n.isRead) unreadUris.add(n.uri)
    await hydrate(list)
    return { items: list, cursor: next }
  },
  { keyOf: (n) => n.uri },
)

// ミュート・ブロック中のユーザーからの通知は表示しない (この画面でミュート・ブロックした相手も)
const hidden = reactive(new Set<string>())
const visible = computed(() => visibleNotifications(items.value, hidden))
function hide(did: string) {
  hidden.add(did)
}

// 通知ごとのミュート・ブロックのダイアログ (#109)
type Moderation = InstanceType<typeof AuthorModeration>
const moderation: Record<string, Moderation | undefined> = {}
function setModeration(uri: string, el: unknown) {
  if (el) moderation[uri] = el as Moderation
  else delete moderation[uri]
}

async function markSeen() {
  try {
    await useAgent().updateSeenNotifications(new Date().toISOString())
    bsky.unreadCount = 0
  } catch {
    // 既読化の失敗は表示に影響しないため無視
  }
}

// タブを切り替えたら最初から読み直す (読み込み中の前のタブの結果は useFeed が捨てる)
// 既読にするのは「すべて」を見ているときだけ (絞り込み中に、見ていない種類の通知まで既読にしない)
watch(filter, async (f) => {
  await reset()
  if (f === 'all' && bsky.unreadCount > 0) markSeen()
})

let mounted = false
onMounted(async () => {
  await loadMore()
  markSeen()
  mounted = true
})
// KeepAlive から戻ってきたときだけ、未読があれば再取得する (初回の onActivated は除く)
onActivated(async () => {
  if (mounted && bsky.unreadCount > 0) {
    await reset()
    if (filter.value === 'all') markSeen()
  }
})
</script>

<style scoped>
.notification {
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.notification__tabs {
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.notification--unread {
  background: rgb(var(--v-theme-primary), 0.06);
}

.notification__icon {
  width: 42px;
  flex-shrink: 0;
}

.notification__body {
  flex: 1;
  min-width: 0;
}

.notification__menu {
  flex-shrink: 0;
  margin: -4px -8px 0 0;
}

.notification__text {
  margin: 4px 0 0;
}

.notification__text a {
  color: inherit;
}

.notification__subject {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-top: 4px;
  color: inherit;
  opacity: 0.8;
  text-decoration: none;
  white-space: pre-wrap;
}
</style>
