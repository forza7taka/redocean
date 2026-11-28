<template>
  <div class="thread-replies" :class="{ 'thread-replies--nested': depth > 0 }">
    <template v-for="node in sorted" :key="node.key">
      <template v-if="node.thread">
        <PostItem
          :post="node.thread.post"
          in-thread
          :thread-line="hasChildren(node) && !isCollapsed(node)"
          :class="{ 'thread-replies__post--no-border': canCollapse(node) }"
          @deleted="$emit('deleted', $event)"
        />
        <!-- 返信の折りたたみ (#44) -->
        <div v-if="canCollapse(node)" class="thread-replies__toggle" :class="{ 'thread-replies__toggle--collapsed': isCollapsed(node) }">
          <v-btn
            variant="text"
            size="small"
            :prepend-icon="isCollapsed(node) ? 'mdi-chevron-right' : 'mdi-chevron-down'"
            :aria-expanded="!isCollapsed(node)"
            :aria-controls="`${uid}-${node.index}`"
            @click="toggle(node)"
          >
            {{ isCollapsed(node) ? $t('displayPlus.thread.expand', { n: node.count }) : $t('displayPlus.thread.collapse') }}
            <!-- 同じ文字のボタンが並ぶため、どの投稿への返信かを読み上げに足す -->
            <span class="sr-only">{{ $t('displayPlus.thread.target', { name: nameOf(node) }) }}</span>
          </v-btn>
        </div>
        <div v-if="hasChildren(node)" :id="`${uid}-${node.index}`">
          <ThreadReplies
            v-if="!isCollapsed(node)"
            :replies="node.thread.replies!"
            :depth="depth + 1"
            :sort="sort"
            @deleted="$emit('deleted', $event)"
          />
        </div>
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
import { computed, ref, useId } from 'vue'
import PostItem from './PostItem.vue'
import { threadRoute } from '@/lib/uri'
import { countReplies, toggleCollapsed } from '@/lib/thread'
import { useSettingsStore } from '@/stores/settings'
import { AppBskyFeedDefs } from '@atproto/api'
import type { ThreadViewPost } from '@/types'

type ReplyNode = NonNullable<ThreadViewPost['replies']>[number]

const props = withDefaults(defineProps<{ replies: ReplyNode[]; depth?: number; sort?: string; maxDepth?: number }>(), {
  depth: 0,
  sort: 'hotness',
  maxDepth: 4,
})
defineEmits<{ deleted: [uri: string] }>()

const uid = useId()
const settings = useSettingsStore()

interface Node {
  key: string
  index: number
  thread: ThreadViewPost | null
  blocked: boolean
  /** 読み込み済みの子孫の返信の数 */
  count: number
}

function normalize(n: ReplyNode, i: number): Node {
  if (AppBskyFeedDefs.isThreadViewPost(n)) return { key: n.post.uri, index: i, thread: n, blocked: false, count: countReplies(n) }
  const uri = 'uri' in n && typeof n.uri === 'string' ? n.uri : String(i)
  return { key: uri, index: i, thread: null, blocked: AppBskyFeedDefs.isBlockedPost(n), count: 0 }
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

// 折りたたんだ返信 (KeepAlive で画面に戻っても保つ)
const collapsed = ref<Set<string>>(new Set())
const hasChildren = (n: Node) => Boolean(n.thread?.replies?.length) && props.depth < props.maxDepth
const canCollapse = (n: Node) => settings.features.collapseReplies && hasChildren(n)
const isCollapsed = (n: Node) => settings.features.collapseReplies && collapsed.value.has(n.key)
const nameOf = (n: Node) => n.thread?.post.author.displayName || n.thread?.post.author.handle || ''
function toggle(n: Node) {
  collapsed.value = toggleCollapsed(collapsed.value, n.key)
}
</script>

<style scoped>
.thread-replies--nested {
  margin-left: 24px;
  min-width: 0;
  border-left: 2px solid rgb(var(--v-border-color), 0.15);
}

/* 折りたたみボタンまでを 1 つの投稿として区切る (投稿の下線はボタンの下に移す) */
.thread-replies .thread-replies__post--no-border {
  border-bottom: none;
}

.thread-replies__toggle {
  padding: 0 16px 4px 62px;
}

.thread-replies__toggle--collapsed {
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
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

  .thread-replies__toggle {
    padding-left: 48px;
  }
}
</style>
