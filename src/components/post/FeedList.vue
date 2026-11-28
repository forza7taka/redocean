<template>
  <div class="feed-list">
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
})
defineEmits(['load', 'deleted'])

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
