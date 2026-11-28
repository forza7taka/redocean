<template>
  <div class="search-pane__bar">
    <span class="search-pane__q">{{ $t('feedsPlus.searchTab', { q }) }}</span>
    <v-btn
      icon="mdi-magnify"
      variant="text"
      size="small"
      :to="{ name: 'search', query: { q } }"
      :aria-label="$t('feedsPlus.openSearch')"
      :title="$t('feedsPlus.openSearch')"
    />
    <v-btn
      icon="mdi-tab-remove"
      variant="text"
      size="small"
      :aria-label="$t('feedsPlus.removeTab')"
      :title="$t('feedsPlus.removeTab')"
      @click="removeTab"
    />
  </div>
  <FeedList
    :items="items"
    :pending-count="pending.length"
    :loading="loading"
    :done="done"
    :error="error"
    @show-pending="showPending"
    @load="loadMore"
    @deleted="(uri) => remove((i) => i.post.uri === uri)"
  />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import FeedList from './FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { removeSearchTab } from '@/lib/searchTabs'
import { useToast } from '@/common/toast'
import type { FeedViewPost } from '@/types'

const props = defineProps<{
  /** 検索語 (ハッシュタグは「#タグ」) */
  q: string
}>()
const { t } = useI18n()
const toast = useToast()

async function fetchPage(cursor?: string): Promise<FeedPage<FeedViewPost>> {
  // ホームのタブは新しい順で表示する
  const { data } = await useAgent().app.bsky.feed.searchPosts({ q: props.q, sort: 'latest', cursor, limit: 30 })
  return { items: data.posts.map((post) => ({ post })), cursor: data.cursor }
}

function removeTab() {
  removeSearchTab(props.q)
  toast.success(t('feedsPlus.tabRemoved'))
}

const { items, pending, loading, done, error, loadMore, showPending, remove } = useFeed(fetchPage, { refreshInterval: 60_000 })
onMounted(loadMore)
</script>

<style scoped>
.search-pane__bar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px 4px 16px;
  border-bottom: 1px solid var(--dads-divider);
}

.search-pane__q {
  flex: 1;
  min-width: 0;
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
  overflow-wrap: anywhere;
}
</style>
