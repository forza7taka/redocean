<template>
  <div ref="body" class="deck-column__body">
    <template v-for="n in visible" :key="n.uri">
      <PostItem
        v-if="isPostReason(n.reason) && posts[n.uri]"
        :post="posts[n.uri]!"
        :class="{ 'deck-notification--unread': !n.isRead }"
        hide-filtered
      />
      <div v-else class="deck-notification" :class="{ 'deck-notification--unread': !n.isRead }">
        <v-icon :icon="notificationIcon(n.reason)" :color="notificationColor(n.reason)" class="deck-notification__icon" />
        <div class="deck-notification__body">
          <UserAvatar :profile="n.author" :size="32" />
          <p class="deck-notification__text">
            <router-link :to="profileRoute(n.author.handle)" class="font-weight-bold">{{
              n.author.displayName || n.author.handle
            }}</router-link>
            {{ textOf(n.reason) }}
            <span class="text-medium-emphasis">
              ·
              <time :datetime="n.indexedAt" :title="formatFullDate(n.indexedAt, locale)">{{ formatDate(n.indexedAt, locale) }}</time></span
            >
          </p>
          <router-link
            v-if="n.reasonSubject && posts[n.reasonSubject]"
            :to="threadRoute(n.reasonSubject)"
            class="deck-notification__subject"
          >
            {{ recordOf(posts[n.reasonSubject]!)?.text || $t('notification.yourPost') }}
          </router-link>
        </div>
      </div>
    </template>
    <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="items.length === 0" @load="loadMore" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import UserAvatar from '@/components/common/UserAvatar.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import PostItem from '@/components/post/PostItem.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { formatDate, formatFullDate } from '@/lib/format'
import { profileRoute, threadRoute } from '@/lib/uri'
import { recordOf } from '@/lib/post'
import { isPostReason, notificationColor, notificationIcon, urisToHydrate, visibleNotifications } from '@/lib/notificationItems'
import type { Notification, PostView } from '@/types'

// デッキの通知の列。既読にはしない (通知画面を開いたときに既読にする)
const { t, locale } = useI18n()
const body = ref<HTMLElement | null>(null)
/** URI -> postView */
const posts = reactive<Record<string, PostView>>({})

const textOf = (reason: string) => {
  const key = `notification.reasons.${reason}`
  const text = t(key)
  return text === key ? t('notification.reasons.other') : text
}

async function hydrate(list: Notification[]) {
  const missing = urisToHydrate(list, (u) => u in posts)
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
  {
    keyOf: (n) => n.uri,
    refreshInterval: 60_000,
    isAtTop: () => (body.value?.scrollTop ?? 0) < 120,
    scrollToTop: () => body.value?.scrollTo({ top: 0, behavior: 'smooth' }),
  },
)

const visible = computed(() => visibleNotifications(items.value))

function reload() {
  body.value?.scrollTo({ top: 0 })
  return reset()
}

defineExpose({ reload })
onMounted(loadMore)
</script>

<style scoped>
.deck-notification {
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.deck-notification--unread {
  background: rgb(var(--v-theme-primary), 0.06);
}

.deck-notification__icon {
  width: 32px;
  flex-shrink: 0;
}

.deck-notification__body {
  flex: 1;
  min-width: 0;
}

.deck-notification__text {
  margin: 4px 0 0;
  overflow-wrap: anywhere;
}

.deck-notification__text a {
  color: inherit;
}

.deck-notification__subject {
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
