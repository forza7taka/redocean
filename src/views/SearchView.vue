<template>
  <div class="page">
    <PageHeader :title="$t('search.title')" />
    <form class="pa-4" role="search" @submit.prevent="submit">
      <v-text-field
        v-model="input"
        :label="$t('search.placeholder')"
        prepend-inner-icon="mdi-magnify"
        variant="outlined"
        clearable
        hide-details
        autofocus
      />
    </form>
    <template v-if="q">
      <v-tabs v-model="tab" :aria-label="$t('search.tabsLabel')">
        <v-tab value="top">{{ $t('search.top') }}</v-tab>
        <v-tab value="latest">{{ $t('search.latest') }}</v-tab>
        <v-tab value="users">{{ $t('search.users') }}</v-tab>
      </v-tabs>
      <template v-if="tab === 'users'">
        <ActorItem v-for="a in users.items.value" :key="a.did" :actor="a" />
        <InfiniteLoader
          :loading="users.loading.value"
          :done="users.done.value"
          :error="users.error.value"
          :empty="users.items.value.length === 0"
          @load="users.loadMore"
        />
      </template>
      <FeedList
        v-else
        :items="posts.items.value"
        :loading="posts.loading.value"
        :done="posts.done.value"
        :error="posts.error.value"
        @load="posts.loadMore"
        @deleted="(uri: string) => posts.remove((i) => i.post.uri === uri)"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import FeedList from '@/components/post/FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { paramString } from '@/lib/uri'
import type { FeedViewPost, ProfileView } from '@/types'

type Tab = 'top' | 'latest' | 'users'

const route = useRoute()
const router = useRouter()
// KeepAlive で検索語ごとにインスタンスが分かれるため、クエリは生成時に一度だけ読む
const q = paramString(route.query.q)
const input = ref(q)
const tab = ref<Tab>('top')

const posts = useFeed<FeedViewPost>(async (cursor): Promise<FeedPage<FeedViewPost>> => {
  const sort = tab.value === 'latest' ? 'latest' : 'top'
  const { data } = await useAgent().app.bsky.feed.searchPosts({ q, sort, cursor, limit: 30 })
  return { items: data.posts.map((post) => ({ post })), cursor: data.cursor }
})
const users = useFeed<ProfileView>(
  async (cursor) => {
    const { data } = await useAgent().searchActors({ q, cursor, limit: 30 })
    return { items: data.actors, cursor: data.cursor }
  },
  { keyOf: (a) => a.did },
)

function submit() {
  const value = (input.value ?? '').trim()
  if (value && value !== q) router.push({ name: 'search', query: { q: value } })
}

function load() {
  if (!q) return
  if (tab.value === 'users') users.reset()
  else posts.reset()
}

load()
watch(tab, load)
</script>
