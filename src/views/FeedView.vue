<template>
  <div class="page">
    <PageHeader :title="title" />
    <FeedList :items="items" :pending-count="pending.length" :loading="loading" :done="done" @show-pending="showPending" @load="loadMore" @deleted="onDeleted" />
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import FeedList from '@/components/post/FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'

// 単一のカスタムフィード (app.bsky.feed.generator) を表示する
const props = defineProps({
  /** 省略時は route.params.uri */
  uri: { type: String, default: '' },
  defaultTitle: { type: String, default: '' },
})
const route = useRoute()
const feedUri = props.uri || route.params.uri
const title = ref(props.defaultTitle)

const { items, pending, loading, done, loadMore, showPending, remove } = useFeed(
  async (cursor) => {
    const { data } = await useAgent().app.bsky.feed.getFeed({ feed: feedUri, cursor, limit: 30 })
    return { items: data.feed, cursor: data.cursor }
  },
  { refreshInterval: 60_000 },
)

function onDeleted(uri) {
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
