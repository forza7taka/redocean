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
    <!-- フォロー中の人だけ (#114) -->
    <div v-if="settings.features.notificationFollowingOnly" class="notification__options">
      <v-switch v-model="followingOnlyOn" :label="$t('notification.followingOnly')" color="primary" density="compact" hide-details inset />
    </div>
    <template v-for="g in groups" :key="g.key">
      <PostItem
        v-if="isPostReason(g.reason) && posts[g.latest.uri]"
        :post="posts[g.latest.uri]!"
        :class="{ 'notification--unread': isUnread(g.latest) }"
        hide-filtered
        :author-actions="settings.features.notificationBlock"
        @author-hidden="hide"
      />
      <NotificationGroupItem
        v-else
        class="notification"
        :group="g"
        :subject="g.reasonSubject ? posts[g.reasonSubject] : undefined"
        :unread="g.items.some(isUnread)"
      >
        <!-- 通知の相手をその場でミュート・ブロック (#109)。まとめた通知 (相手が複数) では出さない -->
        <template
          v-if="settings.features.notificationBlock && g.authors.length === 1 && g.latest.author.did !== accounts.activeDid"
          #actions
        >
          <v-menu>
            <template #activator="{ props: menuProps }">
              <v-btn
                v-bind="menuProps"
                icon="mdi-dots-horizontal"
                size="small"
                variant="text"
                class="notification__menu"
                :aria-label="$t('smallProfile.notification.actions', { name: g.latest.author.displayName || g.latest.author.handle })"
              />
            </template>
            <v-list density="compact">
              <v-list-item prepend-icon="mdi-volume-off" :title="$t('profile.mute')" @click="moderate(g.latest.author, 'mute')" />
              <v-list-item prepend-icon="mdi-account-cancel" :title="$t('profile.block')" @click="moderate(g.latest.author, 'block')" />
            </v-list>
          </v-menu>
        </template>
      </NotificationGroupItem>
    </template>
    <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="groups.length === 0" @load="loadMore" />
    <!--
      ミュート・ブロックのダイアログは一覧の外に 1 つだけ置く (#109・#114)。
      続きのページでまとまりに人が加わってメニューが消えても、開いているダイアログは消えない
    -->
    <AuthorModeration v-if="moderationTarget" ref="moderation" :author="moderationTarget" @hidden="hide" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onMounted, reactive, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import PageHeader from '@/components/common/PageHeader.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import PostItem from '@/components/post/PostItem.vue'
import NotificationGroupItem from '@/components/notification/NotificationGroupItem.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { useBskyStore } from '@/stores/bsky'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import {
  filterByReason,
  fromFollowing,
  groupNotifications,
  isPostReason,
  NOTIFICATION_FILTERS,
  NOTIFICATION_FILTER_KEYS,
  urisToHydrate,
  visibleNotifications,
} from '@/lib/notificationItems'
import type { NotificationFilter } from '@/lib/notificationItems'
import AuthorModeration from '@/components/common/AuthorModeration.vue'
import type { Notification, PostView } from '@/types'
import { hasMultipleAccounts } from '@/lib/multiAccount'

// スマートフォンでは矢印を出さず、タブを横にスワイプする (プロフィールのタブと同じ)
const { mdAndUp, smAndUp } = useDisplay()
const bsky = useBskyStore()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const showAllAccounts = computed(() => settings.features.allAccountNotifications && hasMultipleAccounts(accounts.accounts))
/** URI -> postView */
const posts = reactive<Record<string, PostView>>({})

// 通知対象の投稿を getPosts でまとめて取得する (25 件ずつ)
async function hydrate(list: Notification[]) {
  const missing = urisToHydrate(list, (u) => u in posts)
  for (let i = 0; i < missing.length; i += 25) {
    const { data } = await useAgent().getPosts({ uris: missing.slice(i, i + 25) })
    data.posts.forEach((p) => (posts[p.uri] = p))
  }
}

/** 種類のタブ (#126)。機能がオフのときは常にすべて */
const filterTab = ref<NotificationFilter>('all')
const filter = computed<NotificationFilter>(() => (settings.features.notificationFilter ? filterTab.value : 'all'))
/** フォロー中の人だけ (#114)。この画面を開いている間だけ (保存しない)。機能がオフのときは絞らない */
const followingOnlyOn = ref(false)
const followingOnly = computed(() => settings.features.notificationFollowingOnly && followingOnlyOn.value)
/** 絞り込まずにすべてを見ているか (既読にするのはこのときだけ) */
const viewingAll = computed(() => filter.value === 'all' && !followingOnly.value)
/** この画面で未読として読んだ通知 (既読にしたあとも色を残す) */
const unreadUris = reactive(new Set<string>())
const isUnread = (n: Notification) => !n.isRead || unreadUris.has(n.uri)

const { items, loading, done, error, loadMore, reset } = useFeed<Notification>(
  async (cursor) => {
    const current = filter.value
    const following = followingOnly.value
    const reasons = NOTIFICATION_FILTERS[current]
    // 絞り込んで 1 ページが空になったときは続きを読む (空のページで終わりと判定されないよう、数ページまで。
    // 公式の AppView は reasons で絞るので、種類のタブはふつう 1 回で済む。フォロー中の人だけは端末で絞るため、
    // 空のページが続くことがある。5 ページ続けて空なら、その先は読まない)
    const agent = useAgent()
    let next = cursor
    let list: Notification[] = []
    for (let i = 0; i < 5; i++) {
      const { data } = await agent.listNotifications({ cursor: next, limit: 40, ...(reasons ? { reasons: [...reasons] } : {}) })
      list = filterByReason(data.notifications, current)
      if (following) list = fromFollowing(list)
      next = data.cursor
      // 絞り込みを切り替えたら、古い絞り込みの続きは読まない (結果は useFeed が捨てる)
      if (list.length > 0 || !next || filter.value !== current || followingOnly.value !== following) break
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
// 同じ投稿へのいいね・リポストを 1 件にまとめる (#114)。読み込んだ全ページをまとめるので、ページの境目で割れない
const groups = computed(() => groupNotifications(visible.value, { enabled: settings.features.notificationGroup }))
function hide(did: string) {
  hidden.add(did)
}

// 通知の相手のミュート・ブロックのダイアログ (#109)。一覧の外に 1 つだけ置き、対象の人を渡して開く
type Moderation = InstanceType<typeof AuthorModeration>
type Author = Notification['author']
const moderation = ref<Moderation | null>(null)
const moderationTarget = ref<Author | null>(null)
async function moderate(author: Author, action: 'mute' | 'block') {
  moderationTarget.value = author
  // 対象を差し替えたダイアログが描画されてから開く
  await nextTick()
  moderation.value?.[action]()
}

async function markSeen() {
  try {
    await useAgent().updateSeenNotifications(new Date().toISOString())
    bsky.unreadCount = 0
  } catch {
    // 既読化の失敗は表示に影響しないため無視
  }
}

// 絞り込み (タブ・フォロー中の人だけ) を切り替えたら最初から読み直す (読み込み中の前の結果は useFeed が捨てる)
// 既読にするのは「すべて」を絞り込まずに見ているときだけ (見ていない通知まで既読にしない)
watch([filter, followingOnly], async () => {
  await reset()
  if (viewingAll.value && bsky.unreadCount > 0) markSeen()
})

let mounted = false
onMounted(async () => {
  await loadMore()
  if (viewingAll.value) markSeen()
  mounted = true
})
// KeepAlive から戻ってきたときだけ、未読があれば再取得する (初回の onActivated は除く)
onActivated(async () => {
  if (mounted && bsky.unreadCount > 0) {
    await reset()
    if (viewingAll.value) markSeen()
  }
})
</script>

<style scoped>
.notification__tabs {
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.notification__options {
  display: flex;
  justify-content: flex-end;
  padding: 0 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.notification--unread {
  background: rgb(var(--v-theme-primary), 0.06);
}

.notification__menu {
  flex-shrink: 0;
  margin: -4px -8px 0 0;
}
</style>
