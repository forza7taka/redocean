<template>
  <div class="page">
    <PageHeader :title="title">
      <template #actions><FeedViewMenu :feed-key="feedKey" /></template>
    </PageHeader>
    <FeedList
      :items="items"
      :pending-count="pending.length"
      :loading="loading"
      :done="done"
      :error="error"
      :view-prefs="viewPrefsForFeed({ type: 'feed', value: feedUri })"
      @show-pending="showPending"
      @load="loadMore"
      @deleted="onDeleted"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import FeedList from '@/components/post/FeedList.vue'
import FeedViewMenu from '@/components/post/FeedViewMenu.vue'
import { feedViewKey, viewPrefsForFeed } from '@/lib/repostFilter'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { paramString } from '@/lib/uri'
import type { FeedViewPost } from '@/types'
import { useSettingsStore } from '@/stores/settings'

// 単一のカスタムフィード (app.bsky.feed.generator) を表示する
const props = withDefaults(
  defineProps<{
    /** 省略時は route.params.uri */
    uri?: string
    defaultTitle?: string
  }>(),
  { uri: '', defaultTitle: '' },
)
const route = useRoute()
const settings = useSettingsStore()
const feedUri = props.uri || paramString(route.params.uri)
const title = ref(props.defaultTitle)
const feedKey = feedViewKey({ type: 'feed', value: feedUri })

const { items, pending, loading, done, error, loadMore, showPending, remove } = useFeed<FeedViewPost>(
  async (cursor) => {
    const { data } = await useAgent().app.bsky.feed.getFeed({ feed: feedUri, cursor, limit: 30 })
    return { items: data.feed, cursor: data.cursor }
  },
  { refreshInterval: 60_000, holdNew: () => settings.display.keepScrollOnNew },
)

function onDeleted(uri: string) {
  remove((item) => item.post.uri === uri)
}

onMounted(async () => {
  loadMore()
  if (!title.value) {
    try {
      const { data } = await useAgent().app.bsky.feed.getFeedGenerator({ feed: feedUri })
      title.value = data.view.displayName
    } catch {
      title.value = ''
    }
  }
})
</script>
