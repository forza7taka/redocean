<template>
  <div class="page">
    <PageHeader :title="title" />
    <FeedList
      :domain-mute="false"
      :items="items"
      :loading="loading"
      :done="done"
      :error="error"
      :empty-text="emptyText"
      @load="loadMore"
      @deleted="onDeleted"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AppBskyFeedDefs } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import FeedList from '@/components/post/FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { paramString } from '@/lib/uri'
import type { FeedViewPost } from '@/types'

// 投稿の一覧を表示する画面: ブックマーク (bookmarks) / ある投稿を引用した投稿 (quotes)
const route = useRoute()
const { t } = useI18n()
const kind = String(route.meta.kind ?? 'bookmarks')
// KeepAlive で画面ごとにインスタンスが分かれるため、対象は生成時に一度だけ読む
const uri = paramString(route.params.uri)

const title = computed(() => (kind === 'quotes' ? t('post.quotes') : t('nav.bookmarks')))
const emptyText = computed(() => (kind === 'bookmarks' ? t('bookmarks.empty') : ''))

async function fetchPage(cursor?: string): Promise<FeedPage<FeedViewPost>> {
  const agent = useAgent()
  if (kind === 'quotes') {
    const { data } = await agent.app.bsky.feed.getQuotes({ uri, cursor, limit: 30 })
    return { items: data.posts.map((post) => ({ post })), cursor: data.cursor }
  }
  const { data } = await agent.app.bsky.bookmark.getBookmarks({ cursor, limit: 30 })
  // 削除済み・ブロックされた投稿は一覧に出さない
  const items = data.bookmarks.flatMap((b) => (AppBskyFeedDefs.isPostView(b.item) ? [{ post: b.item }] : []))
  return { items, cursor: data.cursor }
}

const { items, loading, done, error, loadMore, remove } = useFeed(fetchPage)

function onDeleted(postUri: string) {
  remove((item) => item.post.uri === postUri)
}

onMounted(loadMore)
</script>
