<template>
  <div ref="body" class="deck-column__body">
    <template v-for="g in groups" :key="g.key">
      <PostItem
        v-if="isPostReason(g.reason) && posts[g.latest.uri]"
        :post="posts[g.latest.uri]!"
        :class="{ 'deck-notification--unread': !g.latest.isRead }"
        hide-filtered
      />
      <NotificationGroupItem
        v-else
        class="deck-notification"
        compact
        :group="g"
        :subject="g.reasonSubject ? posts[g.reasonSubject] : undefined"
        :unread="g.items.some((n) => !n.isRead)"
      />
    </template>
    <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="groups.length === 0" @load="loadMore" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import PostItem from '@/components/post/PostItem.vue'
import NotificationGroupItem from '@/components/notification/NotificationGroupItem.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { groupNotifications, isPostReason, urisToHydrate, visibleNotifications } from '@/lib/notificationItems'
import { useSettingsStore } from '@/stores/settings'
import type { Notification, PostView } from '@/types'

// デッキの通知の列。既読にはしない (通知画面を開いたときに既読にする)
const settings = useSettingsStore()
const body = ref<HTMLElement | null>(null)
/** URI -> postView */
const posts = reactive<Record<string, PostView>>({})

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
// 同じ投稿へのいいね・リポストを 1 件にまとめる (#114。通知の画面と同じ設定)
const groups = computed(() => groupNotifications(visible.value, { enabled: settings.features.notificationGroup }))

function reload() {
  body.value?.scrollTo({ top: 0 })
  return reset()
}

defineExpose({ reload })
onMounted(loadMore)
</script>

<style scoped>
.deck-notification--unread {
  background: rgb(var(--v-theme-primary), 0.06);
}
</style>
