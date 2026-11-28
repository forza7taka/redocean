<template>
  <FeedList
    :items="items"
    :pending-count="pending.length"
    :loading="loading"
    :done="done"
    :view-prefs="isFollowing ? bsky.homeFeedViewPrefs : null"
    @show-pending="showPending"
    @load="loadMore"
    @deleted="(uri) => remove((i) => i.post.uri === uri)"
  />
</template>

<script setup>
import { onMounted } from 'vue'
import FeedList from './FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { useBskyStore } from '@/stores/bsky'

const props = defineProps({
  /** app.bsky.actor.defs#savedFeed ({type: 'timeline'|'feed'|'list', value}) */
  feed: { type: Object, required: true },
})
const bsky = useBskyStore()
const isFollowing = props.feed.type === 'timeline'

async function fetchPage(cursor) {
  const agent = useAgent()
  const params = { cursor, limit: 30 }
  let data
  if (props.feed.type === 'timeline') {
    ;({ data } = await agent.getTimeline(params))
  } else if (props.feed.type === 'list') {
    ;({ data } = await agent.app.bsky.feed.getListFeed({ ...params, list: props.feed.value }))
  } else {
    ;({ data } = await agent.app.bsky.feed.getFeed({ ...params, feed: props.feed.value }))
  }
  return { items: data.feed, cursor: data.cursor }
}

const { items, pending, loading, done, loadMore, showPending, remove } = useFeed(fetchPage, { refreshInterval: 60_000 })
onMounted(loadMore)
</script>
