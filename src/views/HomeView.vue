<template>
  <div class="page">
    <h1 class="sr-only">{{ all ? $t('nav.feeds') : $t('nav.home') }}</h1>
    <div class="home-tabs">
      <v-tabs v-model="tab" show-arrows density="comfortable" :aria-label="$t('feeds.tabs')">
        <v-tab v-for="f in tabs" :key="f.id" :value="f.id">{{ nameOf(f) }}</v-tab>
      </v-tabs>
      <v-btn v-if="all" icon="mdi-cog-outline" variant="text" :to="{ name: 'customFeedSort' }" :aria-label="$t('feeds.manage')" />
    </div>
    <div v-if="!tabs.length && bsky.prefs" class="pa-6 text-center">
      <p>{{ $t('feeds.noSaved') }}</p>
      <v-btn class="mt-4" :to="{ name: 'customFeedList' }" variant="flat" color="primary">{{ $t('feeds.discover') }}</v-btn>
    </div>
    <keep-alive :max="5">
      <SavedFeedPane v-if="current" :key="current.id" :feed="current" />
    </keep-alive>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SavedFeedPane from '@/components/post/SavedFeedPane.vue'
import { useBskyStore } from '@/stores/bsky'
import { useAgent } from '@/lib/agent'
import type { SavedFeed } from '@/types'

const props = defineProps({
  /** true: 保存済みフィードすべて / false: ピン留めのみ (ホーム) */
  all: Boolean,
})
const { t } = useI18n()
const bsky = useBskyStore()
const tab = ref<string | null>(null)
const names = reactive<Record<string, string>>({})

const FOLLOWING: SavedFeed = { id: 'following', type: 'timeline', value: 'following', pinned: true }

const tabs = computed(() => {
  const list = (props.all ? bsky.savedFeeds : bsky.pinnedFeeds).filter((f) => ['timeline', 'feed', 'list'].includes(f.type))
  if (!props.all && !list.some((f) => f.type === 'timeline')) {
    return [FOLLOWING, ...list]
  }
  return list
})
const current = computed(() => tabs.value.find((f) => f.id === tab.value) ?? tabs.value[0] ?? null)

function nameOf(f: SavedFeed) {
  if (f.type === 'timeline') return t('feeds.following')
  return names[f.value] ?? '…'
}

// フィード / リストの表示名を取得する
watch(
  tabs,
  async (list) => {
    if (!tab.value && list.length) tab.value = list[0].id
    const agent = useAgent()
    const feeds = list.filter((f) => f.type === 'feed' && !names[f.value]).map((f) => f.value)
    if (feeds.length) {
      try {
        const { data } = await agent.app.bsky.feed.getFeedGenerators({ feeds })
        data.feeds.forEach((g) => (names[g.uri] = g.displayName))
      } catch {
        // 取得失敗時は URI のまま
      }
    }
    for (const f of list.filter((f) => f.type === 'list' && !names[f.value])) {
      try {
        const { data } = await agent.app.bsky.graph.getList({ list: f.value, limit: 1 })
        names[f.value] = data.list.name
      } catch {
        names[f.value] = f.value
      }
    }
  },
  { immediate: true },
)
</script>

<style scoped>
.home-tabs {
  display: flex;
  align-items: center;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  position: sticky;
  top: var(--v-layout-top, 64px);
  z-index: 2;
  background: rgb(var(--v-theme-surface));
}
.home-tabs .v-tabs {
  flex: 1;
  min-width: 0;
}
</style>
