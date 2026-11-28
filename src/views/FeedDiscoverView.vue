<template>
  <div class="page">
    <PageHeader :title="$t('feeds.discover')" />
    <div class="pa-4">
      <v-text-field
        v-model="query"
        :label="$t('feeds.search')"
        prepend-inner-icon="mdi-magnify"
        variant="outlined"
        clearable
        hide-details
        @keydown.enter="reset"
        @click:clear="clearQuery"
      />
    </div>
    <FeedGeneratorItem v-for="f in items" :key="f.uri" :feed="f">
      <div class="d-flex flex-column ga-1">
        <v-btn
          size="small"
          :variant="savedOf(f.uri) ? 'outlined' : 'flat'"
          color="primary"
          :prepend-icon="savedOf(f.uri) ? 'mdi-check' : 'mdi-plus'"
          @click="toggleSaved(f)"
        >
          {{ savedOf(f.uri) ? $t('feeds.saved') : $t('feeds.save') }}
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          :prepend-icon="savedOf(f.uri)?.pinned ? 'mdi-pin' : 'mdi-pin-outline'"
          :aria-pressed="Boolean(savedOf(f.uri)?.pinned)"
          @click="togglePinned(f)"
        >
          {{ savedOf(f.uri)?.pinned ? $t('feeds.unpin') : $t('feeds.pin') }}
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          :prepend-icon="f.viewer?.like ? 'mdi-heart' : 'mdi-heart-outline'"
          :color="f.viewer?.like ? 'error' : undefined"
          :aria-pressed="Boolean(f.viewer?.like)"
          @click="like(f)"
        >
          {{ $t('post.like') }}
        </v-btn>
      </div>
    </FeedGeneratorItem>
    <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="items.length === 0" @load="loadMore" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import PageHeader from '@/components/common/PageHeader.vue'
import FeedGeneratorItem from '@/components/common/FeedGeneratorItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { toggleLike } from '@/lib/actions'
import { useBskyStore } from '@/stores/bsky'
import { useCatchError } from '@/common/catchError'
import type { AtpAgent } from '@atproto/api'
import type { GeneratorView } from '@/types'

const bsky = useBskyStore()
const { catchError } = useCatchError()
const query = ref('')

const { items, loading, done, error, loadMore, reset } = useFeed<GeneratorView>(
  async (cursor) => {
    const { data } = await useAgent().app.bsky.unspecced.getPopularFeedGenerators({ cursor, limit: 30, query: query.value || undefined })
    return { items: data.feeds, cursor: data.cursor }
  },
  { keyOf: (f) => f.uri },
)

function clearQuery() {
  query.value = ''
  reset()
}

const savedOf = (uri: string) => bsky.savedFeeds.find((s) => s.type === 'feed' && s.value === uri)

async function run(fn: (agent: AtpAgent) => Promise<unknown>) {
  try {
    await fn(useAgent())
    await bsky.loadPreferences()
  } catch (e) {
    catchError(e)
  }
}

// 保存済みフィードは savedFeedsPrefV2 (id / type / value / pinned) で管理する
function toggleSaved(f: GeneratorView) {
  const saved = savedOf(f.uri)
  return run((agent) => (saved ? agent.removeSavedFeeds([saved.id]) : agent.addSavedFeeds([{ type: 'feed', value: f.uri, pinned: false }])))
}

function togglePinned(f: GeneratorView) {
  const saved = savedOf(f.uri)
  return run((agent) =>
    saved
      ? agent.updateSavedFeeds([{ ...saved, pinned: !saved.pinned }])
      : agent.addSavedFeeds([{ type: 'feed', value: f.uri, pinned: true }]),
  )
}

async function like(f: GeneratorView) {
  try {
    await toggleLike(f)
  } catch (e) {
    catchError(e)
  }
}

onMounted(loadMore)
</script>
