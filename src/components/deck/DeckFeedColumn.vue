<template>
  <div ref="body" class="deck-column__body">
    <MediaGrid v-if="column.type === 'media'" :items="items" :loading="loading" :done="done" :error="error" @load="loadMore" />
    <FeedList
      v-else
      :items="items"
      :pending-count="pending.length"
      :loading="loading"
      :done="done"
      :error="error"
      :view-prefs="viewPrefs"
      :hide-reposters="column.type !== 'author'"
      :domain-mute="!personal"
      :empty-text="column.type === 'bookmarks' ? $t('bookmarks.empty') : ''"
      @show-pending="showPending"
      @load="loadMore"
      @deleted="(uri) => remove((i) => i.post.uri === uri)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import FeedList from '@/components/post/FeedList.vue'
import MediaGrid from '@/components/post/MediaGrid.vue'
import { useAgent } from '@/lib/agent'
import { columnFetcher } from '@/lib/deck'
import type { DeckColumn } from '@/lib/deck'
import { useFeed } from '@/lib/useFeed'
import { viewPrefsForFeed } from '@/lib/repostFilter'
import type { FeedViewPost } from '@/types'

// デッキの 1 列 (タイムライン・フィード・リスト・ユーザーの投稿・検索・いいね・ブックマーク・画像だけ)。列の中だけでスクロールする
const props = defineProps<{ column: DeckColumn }>()
// Following はホームの設定、カスタムフィード・リストはフィードごとのリポスト・引用の設定 (#104)
const viewPrefs = computed(() => {
  const c = props.column
  if (c.type === 'timeline') return viewPrefsForFeed({ type: 'timeline', value: 'following' })
  if ((c.type === 'feed' || c.type === 'list') && c.uri) return viewPrefsForFeed({ type: c.type, value: c.uri })
  return null
})
// 自分で選んで集めた投稿 (いいね・ブックマーク) は、ドメインのミュートで隠さない (ブックマークの画面と同じ)
const personal = props.column.type === 'likes' || props.column.type === 'bookmarks'
const body = ref<HTMLElement | null>(null)

const { items, pending, loading, done, error, loadMore, showPending, remove, reset } = useFeed<FeedViewPost>(
  (cursor) => columnFetcher(useAgent(), props.column)(cursor),
  {
    // 画像だけの列はグリッドに新着ボタンがないため、定期の新着確認はしない (再読み込みのボタンで取り直す)
    refreshInterval: props.column.type === 'media' ? 0 : 60_000,
    isAtTop: () => (body.value?.scrollTop ?? 0) < 120,
    scrollToTop: () => body.value?.scrollTo({ top: 0, behavior: 'smooth' }),
  },
)

function reload() {
  body.value?.scrollTo({ top: 0 })
  return reset()
}

defineExpose({ reload })
onMounted(loadMore)
</script>
