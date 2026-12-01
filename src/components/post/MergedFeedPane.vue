<template>
  <p v-if="truncated" class="merged-note text-medium-emphasis">{{ $t('feedsPlus.mergedNote', { n: MERGED_FEED_MAX_SOURCES }) }}</p>
  <FeedList
    :items="items"
    :pending-count="pending.length"
    :loading="loading"
    :done="done"
    :error="error"
    :content-filter="filter"
    :empty-text="filter && filter !== 'all' ? $t('feedFilter.empty') : ''"
    @show-pending="showPending"
    @load="loadMore"
    @deleted="(uri) => remove((i) => i.post.uri === uri)"
  />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import FeedList from './FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { createMergedFeed, MERGED_FEED_MAX_SOURCES } from '@/lib/mergedFeed'
import type { SourceFetch } from '@/lib/mergedFeed'
import type { FeedContentFilter } from '@/lib/feedFilter'
import type { SavedFeed } from '@/types'

const props = defineProps<{
  /** まとめる保存済みフィード (タイムライン・カスタムフィード・リスト) */
  feeds: SavedFeed[]
  /** 端末側の絞り込み (#172) */
  filter?: FeedContentFilter
}>()

// 生成時のフィードの組み合わせで固定する (変わったときは呼び出し側で key を変えて作り直す)
const sources = props.feeds.slice(0, MERGED_FEED_MAX_SOURCES)
const truncated = props.feeds.length > MERGED_FEED_MAX_SOURCES

function sourceOf(feed: SavedFeed): SourceFetch {
  return async (cursor) => {
    const agent = useAgent()
    const params = { cursor, limit: 30 }
    const { data } =
      feed.type === 'timeline'
        ? await agent.getTimeline(params)
        : feed.type === 'list'
          ? await agent.app.bsky.feed.getListFeed({ ...params, list: feed.value })
          : await agent.app.bsky.feed.getFeed({ ...params, feed: feed.value })
    return { items: data.feed, cursor: data.cursor }
  }
}

const fetchPage = createMergedFeed(sources.map(sourceOf))
// 新着の確認はフィードの数だけ取得するため、間隔を長めにする
const { items, pending, loading, done, error, loadMore, showPending, remove } = useFeed(fetchPage, { refreshInterval: 180_000 })
onMounted(loadMore)
</script>

<style scoped>
.merged-note {
  margin: 0;
  padding: 8px 16px;
  font-size: var(--font-size-14);
  border-bottom: 1px solid var(--dads-divider);
}
</style>
