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
      :parent="item.reply?.parent?.$type === 'app.bsky.feed.defs#postView' ? item.reply.parent : null"
      hide-filtered
      @deleted="$emit('deleted', $event)"
    />
    <InfiniteLoader :loading="loading" :done="done" :empty="visibleItems.length === 0" :empty-text="emptyText" @load="$emit('load')" />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import PostItem from './PostItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { feedItemKey as keyOf } from '@/lib/useFeed'

const props = defineProps({
  items: { type: Array, required: true },
  loading: Boolean,
  done: Boolean,
  emptyText: { type: String, default: '' },
  /** app.bsky.actor.defs#feedViewPref (Following タイムラインの表示設定) */
  viewPrefs: { type: Object, default: null },
  /** 保留中の新着件数 */
  pendingCount: { type: Number, default: 0 },
})
defineEmits(['load', 'deleted', 'showPending'])

const visibleItems = computed(() => {
  const p = props.viewPrefs
  if (!p) return props.items
  return props.items.filter((item) => {
    const isRepost = item.reason?.$type === 'app.bsky.feed.defs#reasonRepost'
    if (p.hideReposts && isRepost) return false
    if (p.hideReplies && item.reply && !isRepost) return false
    if (p.hideQuotePosts && item.post.embed?.$type?.startsWith('app.bsky.embed.record')) return false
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
