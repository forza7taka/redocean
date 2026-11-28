<template>
  <div class="thread-replies" :class="{ 'thread-replies--nested': depth > 0 }">
    <template v-for="node in sorted" :key="node.key">
      <template v-if="node.thread">
        <PostItem
          :post="node.thread.post"
          in-thread
          :thread-line="Boolean(node.thread.replies?.length) && depth < maxDepth"
          @deleted="$emit('deleted', $event)"
        />
        <ThreadReplies
          v-if="node.thread.replies?.length && depth < maxDepth"
          :replies="node.thread.replies"
          :depth="depth + 1"
          :sort="sort"
          @deleted="$emit('deleted', $event)"
        />
        <router-link v-else-if="node.thread.replies?.length" :to="threadRoute(node.thread.post.uri)" class="thread-replies__more">
          {{ $t('thread.moreReplies') }}
        </router-link>
      </template>
      <div v-else class="thread-replies__missing text-medium-emphasis">
        {{ node.blocked ? $t('thread.blocked') : $t('thread.notFound') }}
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import PostItem from './PostItem.vue'
import { threadRoute } from '@/lib/uri'
import { AppBskyFeedDefs } from '@atproto/api'
import type { ThreadViewPost } from '@/types'

type ReplyNode = NonNullable<ThreadViewPost['replies']>[number]

const props = withDefaults(defineProps<{ replies: ReplyNode[]; depth?: number; sort?: string; maxDepth?: number }>(), {
  depth: 0,
  sort: 'hotness',
  maxDepth: 4,
})
defineEmits<{ deleted: [uri: string] }>()

interface Node {
  key: string
  thread: ThreadViewPost | null
  blocked: boolean
}

function normalize(n: ReplyNode, i: number): Node {
  if (AppBskyFeedDefs.isThreadViewPost(n)) return { key: n.post.uri, thread: n, blocked: false }
  const uri = 'uri' in n && typeof n.uri === 'string' ? n.uri : String(i)
  return { key: uri, thread: null, blocked: AppBskyFeedDefs.isBlockedPost(n) }
}

const time = (n: Node) => new Date(n.thread?.post.indexedAt ?? 0).getTime()
const likes = (n: Node) => n.thread?.post.likeCount ?? 0

// threadViewPrefs.sort に従って並べ替える
const sorted = computed(() => {
  const list = props.replies.map(normalize)
  switch (props.sort) {
    case 'oldest':
      return list.sort((a, b) => time(a) - time(b))
    case 'newest':
      return list.sort((a, b) => time(b) - time(a))
    case 'most-likes':
      return list.sort((a, b) => likes(b) - likes(a))
    default:
      return list
  }
})
</script>

<style scoped>
.thread-replies--nested {
  margin-left: 24px;
  min-width: 0;
  border-left: 2px solid rgb(var(--v-border-color), 0.15);
}

.thread-replies__more {
  display: block;
  padding: 8px 16px 12px 70px;
}

.thread-replies__missing {
  padding: 12px 16px;
}

/* 狭い画面では入れ子の字下げを小さくして横にはみ出さないようにする */
@media (width < 600px) {
  .thread-replies--nested {
    margin-left: 8px;
  }
}
</style>
