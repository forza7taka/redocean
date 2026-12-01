<template>
  <FeedList
    :items="items"
    :pending-count="pending.length"
    :loading="loading"
    :done="done"
    :error="error"
    :view-prefs="isFollowing ? bsky.homeFeedViewPrefs : null"
    :read-marker-id="markerId"
    :content-filter="filter"
    :empty-text="filter && filter !== 'all' ? $t('feedFilter.empty') : ''"
    @show-pending="showPending"
    @load="loadMore"
    @deleted="(uri) => remove((i) => i.post.uri === uri)"
  />
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import FeedList from './FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { useBskyStore } from '@/stores/bsky'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { readMarkerId } from '@/stores/readMarkers'
import type { FeedContentFilter } from '@/lib/feedFilter'
import type { FeedViewPost, SavedFeed } from '@/types'

const props = defineProps<{
  /** app.bsky.actor.defs#savedFeed ({type: 'timeline' | 'feed' | 'list', value}) */
  feed: SavedFeed
  /** 端末側の絞り込み (#172) */
  filter?: FeedContentFilter
}>()
const bsky = useBskyStore()
const settings = useSettingsStore()
const accounts = useAccountsStore()
const isFollowing = props.feed.type === 'timeline'
// 既読位置は時系列に並ぶフィード (Following・リスト) だけで覚える。カスタムフィードは並びが時系列とは限らない
const markerId = computed(() =>
  accounts.activeDid && (props.feed.type === 'timeline' || props.feed.type === 'list')
    ? readMarkerId(accounts.activeDid, props.feed)
    : null,
)

async function fetchPage(cursor?: string): Promise<FeedPage<FeedViewPost>> {
  const agent = useAgent()
  const params = { cursor, limit: 30 }
  const { data } =
    props.feed.type === 'timeline'
      ? await agent.getTimeline(params)
      : props.feed.type === 'list'
        ? await agent.app.bsky.feed.getListFeed({ ...params, list: props.feed.value })
        : await agent.app.bsky.feed.getFeed({ ...params, feed: props.feed.value })
  return { items: data.feed, cursor: data.cursor }
}

const { items, pending, loading, done, error, loadMore, showPending, remove } = useFeed(fetchPage, {
  refreshInterval: 60_000,
  holdNew: () => settings.display.keepScrollOnNew,
})
onMounted(loadMore)
</script>
