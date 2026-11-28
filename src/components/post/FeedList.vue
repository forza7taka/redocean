<template>
  <div class="feed-list">
    <div v-if="pendingCount" class="feed-list__pending">
      <v-btn color="primary" variant="flat" rounded="pill" prepend-icon="mdi-arrow-up" size="small" @click="$emit('showPending')">
        {{ $t('feeds.newPosts', { n: pendingCount }) }}
      </v-btn>
    </div>
    <PostItem
      v-for="item in visibleItems"
      :key="keyOf(item)"
      :post="item.post"
      :reason="item.reason"
      :parent="parentOf(item)"
      hide-filtered
      @deleted="$emit('deleted', $event)"
    />
    <InfiniteLoader
      :loading="loading"
      :done="done"
      :error="error"
      :empty="visibleItems.length === 0"
      :empty-text="emptyText"
      @load="$emit('load')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import PostItem from './PostItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { feedItemKey as keyOf } from '@/lib/useFeed'
import { AppBskyFeedDefs } from '@atproto/api'
import type { BskyFeedViewPreference } from '@atproto/api'
import type { FeedViewPost, PostView } from '@/types'
import { hasImageWithoutAlt } from '@/lib/post'
import { useSettingsStore } from '@/stores/settings'
import { useAccountsStore } from '@/stores/accounts'

const settings = useSettingsStore()
const accounts = useAccountsStore()

function parentOf(item: FeedViewPost): PostView | null {
  const parent = item.reply?.parent
  return parent && AppBskyFeedDefs.isPostView(parent) ? parent : null
}

const props = withDefaults(
  defineProps<{
    items: FeedViewPost[]
    loading?: boolean
    done?: boolean
    error?: string | null
    emptyText?: string
    /** Following タイムラインの表示設定 (app.bsky.actor.defs#feedViewPref) */
    viewPrefs?: Partial<BskyFeedViewPreference> | null
    /** 保留中の新着件数 */
    pendingCount?: number
  }>(),
  { error: null, emptyText: '', viewPrefs: null, pendingCount: 0 },
)
defineEmits(['load', 'deleted', 'showPending'])

const visibleItems = computed(() => {
  const p = props.viewPrefs
  const display = settings.display
  const seen = new Set<string>()
  return props.items.filter((item) => {
    const isRepost = item.reason?.$type === 'app.bsky.feed.defs#reasonRepost'
    const firstTime = !seen.has(item.post.uri)
    seen.add(item.post.uri)
    // 何人もリポストした投稿は最初の 1 回だけ表示する
    if (display.collapseDuplicateReposts && isRepost && !firstTime) return false
    if (display.hideNoAltImages && item.post.author.did !== accounts.activeDid && hasImageWithoutAlt(item.post)) return false
    if (!p) return true
    if (p.hideReposts && isRepost) return false
    if (p.hideReplies && item.reply && !isRepost) return false
    if (p.hideQuotePosts && String(item.post.embed?.$type ?? '').startsWith('app.bsky.embed.record')) return false
    return true
  })
})
</script>

<style scoped>
.feed-list__pending {
  position: sticky;
  top: 72px;
  z-index: 3;
  display: flex;
  justify-content: center;
  height: 0;
  overflow: visible;
}

.feed-list__pending .v-btn {
  margin-top: 8px;
  box-shadow: var(--elevation-2);
}
</style>
