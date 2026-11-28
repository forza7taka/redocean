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
      <v-tabs v-model="tab">
        <v-tab value="top">{{ $t('search.top') }}</v-tab>
        <v-tab value="latest">{{ $t('search.latest') }}</v-tab>
        <v-tab value="users">{{ $t('search.users') }}</v-tab>
      </v-tabs>
      <template v-if="tab === 'users'">
        <ActorItem v-for="a in items" :key="a.did" :actor="a" />
        <InfiniteLoader :loading="loading" :done="done" :empty="items.length === 0" @load="loadMore" />
      </template>
      <FeedList v-else :items="items" :loading="loading" :done="done" @load="loadMore" />
    </template>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import FeedList from '@/components/post/FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'

const route = useRoute()
const router = useRouter()
const q = ref(String(route.query.q ?? ''))
const input = ref(q.value)
const tab = ref('top')

const { items, loading, done, loadMore, reset } = useFeed(
  async (cursor) => {
    const agent = useAgent()
    if (tab.value === 'users') {
      const { data } = await agent.searchActors({ q: q.value, cursor, limit: 30 })
      return { items: data.actors, cursor: data.cursor }
    }
    const { data } = await agent.app.bsky.feed.searchPosts({ q: q.value, sort: tab.value, cursor, limit: 30 })
    return { items: data.posts.map((post) => ({ post })), cursor: data.cursor }
  },
  { keyOf: (i) => i.did ?? i.post.uri },
)

function submit() {
  const value = (input.value ?? '').trim()
  if (value) router.replace({ name: 'search', query: { q: value } })
}

watch(
  () => route.query.q,
  (v) => {
    q.value = String(v ?? '')
    input.value = q.value
    if (q.value) reset()
  },
  { immediate: true },
)
watch(tab, () => q.value && reset())
</script>
