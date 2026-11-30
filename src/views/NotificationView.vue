<template>
  <div class="page">
    <PageHeader :title="$t('notification.title')" :back="false" />
    <template v-for="n in visible" :key="n.uri">
      <PostItem
        v-if="isPostReason(n.reason) && posts[n.uri]"
        :post="posts[n.uri]"
        :class="{ 'notification--unread': !n.isRead }"
        hide-filtered
        :author-actions="settings.features.notificationBlock"
        @author-hidden="hide"
      />
      <div v-else class="notification" :class="{ 'notification--unread': !n.isRead }">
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
import { computed, onActivated, onMounted, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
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
import { visibleNotifications } from '@/lib/notificationItems'
import AuthorModeration from '@/components/common/AuthorModeration.vue'
import type { Notification, PostView } from '@/types'
import { recordOf } from '@/lib/post'

const { t, locale } = useI18n()
const bsky = useBskyStore()
const accounts = useAccountsStore()
const settings = useSettingsStore()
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

const { items, loading, done, error, loadMore, reset } = useFeed<Notification>(
  async (cursor) => {
    const { data } = await useAgent().listNotifications({ cursor, limit: 40 })
    await hydrate(data.notifications)
    return { items: data.notifications, cursor: data.cursor }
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
    markSeen()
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
