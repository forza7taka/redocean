<template>
  <div class="thread-replies" :class="{ 'thread-replies--nested': depth > 0 }">
    <template v-for="node in sorted" :key="node.post?.uri ?? node.uri">
      <template v-if="node.$type === 'app.bsky.feed.defs#threadViewPost'">
        <PostItem :post="node.post" in-thread :thread-line="Boolean(node.replies?.length) && depth < maxDepth" @deleted="$emit('deleted', $event)" />
        <ThreadReplies
          v-if="node.replies?.length && depth < maxDepth"
          :replies="node.replies"
          :depth="depth + 1"
          :sort="sort"
          @deleted="$emit('deleted', $event)"
        />
        <router-link v-else-if="node.replies?.length" :to="threadRoute(node.post.uri)" class="thread-replies__more">
          {{ $t('thread.moreReplies') }}
        </router-link>
      </template>
      <div v-else class="thread-replies__missing text-medium-emphasis">
        {{ node.$type === 'app.bsky.feed.defs#blockedPost' ? $t('thread.blocked') : $t('thread.notFound') }}
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import PostItem from './PostItem.vue'
import { threadRoute } from '@/lib/uri'

const props = defineProps({
  replies: { type: Array, required: true },
  depth: { type: Number, default: 0 },
  sort: { type: String, default: 'hotness' },
  maxDepth: { type: Number, default: 4 },
})
defineEmits(['deleted'])

const time = (n) => new Date(n.post?.indexedAt ?? 0).getTime()

// threadViewPrefs.sort に従って並べ替える
const sorted = computed(() => {
  const list = [...props.replies]
  switch (props.sort) {
    case 'oldest':
      return list.sort((a, b) => time(a) - time(b))
    case 'newest':
      return list.sort((a, b) => time(b) - time(a))
    case 'most-likes':
      return list.sort((a, b) => (b.post?.likeCount ?? 0) - (a.post?.likeCount ?? 0))
    default:
      return list
  }
})
</script>

<style scoped>
.thread-replies--nested {
  margin-left: 24px;
  border-left: 2px solid rgba(var(--v-border-color), 0.15);
}
.thread-replies__more {
  display: block;
  padding: 8px 16px 12px 70px;
}
.thread-replies__missing {
  padding: 12px 16px;
}
</style>
