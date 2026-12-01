<template>
  <div class="page">
    <h1 class="sr-only">{{ all ? $t('nav.feeds') : $t('nav.home') }}</h1>
    <div class="home-tabs">
      <v-tabs v-model="tab" :show-arrows="mdAndUp" density="comfortable" :aria-label="$t('feeds.tabs')">
        <v-tab v-for="f in tabs" :key="f.id" :value="f.id">{{ nameOf(f) }}</v-tab>
        <v-tab v-for="q in searchTabs" :key="searchTabId(q)" :value="searchTabId(q)" prepend-icon="mdi-magnify">{{ q }}</v-tab>
        <v-tab v-if="showMerged" :value="MERGED_TAB_ID" prepend-icon="mdi-layers-outline">{{ $t('feedsPlus.merged') }}</v-tab>
      </v-tabs>
      <FeedViewMenu :feed-key="currentFeedKey" />
      <v-btn v-if="all" icon="mdi-cog-outline" variant="text" :to="{ name: 'customFeedSort' }" :aria-label="$t('feeds.manage')" />
    </div>
    <div v-if="!tabs.length && bsky.prefs" class="pa-6 text-center">
      <p>{{ $t('feeds.noSaved') }}</p>
      <v-btn class="mt-4" :to="{ name: 'customFeedList' }" variant="flat" color="primary">{{ $t('feeds.discover') }}</v-btn>
    </div>
    <keep-alive :max="5">
      <MergedFeedPane v-if="tab === MERGED_TAB_ID && showMerged" :key="mergedKey" :feeds="mergedSources" />
      <SearchFeedPane v-else-if="currentSearch" :key="searchTabId(currentSearch)" :q="currentSearch" />
      <SavedFeedPane v-else-if="current" :key="current.id" :feed="current" />
    </keep-alive>
  </div>
</template>

<script setup lang="ts">
import { useDisplay } from 'vuetify'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SavedFeedPane from '@/components/post/SavedFeedPane.vue'
import MergedFeedPane from '@/components/post/MergedFeedPane.vue'
import SearchFeedPane from '@/components/post/SearchFeedPane.vue'
import FeedViewMenu from '@/components/post/FeedViewMenu.vue'
import { feedViewKey } from '@/lib/repostFilter'
import { MERGED_TAB_ID } from '@/lib/mergedFeed'
import { searchTabId } from '@/lib/searchTabs'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { feedName, loadFeedNames } from '@/lib/feedNames'
import type { SavedFeed } from '@/types'

// スマートフォンではタブの左右矢印を出さず、スワイプで横スクロールさせる
const { mdAndUp } = useDisplay()
const props = defineProps({
  /** true: 保存済みフィードすべて / false: ピン留めのみ (ホーム) */
  all: Boolean,
})
const { t } = useI18n()
const bsky = useBskyStore()
const settings = useSettingsStore()
const tab = ref<string | null>(null)

const FOLLOWING: SavedFeed = { id: 'following', type: 'timeline', value: 'following', pinned: true }

const tabs = computed(() => {
  const list = (props.all ? bsky.savedFeeds : bsky.pinnedFeeds).filter((f) => ['timeline', 'feed', 'list'].includes(f.type))
  if (!props.all && !list.some((f) => f.type === 'timeline')) {
    return [FOLLOWING, ...list]
  }
  return list
})
const current = computed(() => tabs.value.find((f) => f.id === tab.value) ?? tabs.value[0] ?? null)
// 表示中のフィードのリポスト・引用の切り替え (#104)。「すべて」・検索のタブでは出さない
const currentFeedKey = computed(() =>
  tab.value === MERGED_TAB_ID || currentSearch.value || !current.value ? null : feedViewKey(current.value),
)

// 「すべて」: 保存済みフィード (ピン留めしていないものも含む) を時刻順にまとめる。2 つ以上あるときだけ出す
const mergedSources = computed(() => {
  const list = bsky.savedFeeds.filter((f) => ['timeline', 'feed', 'list'].includes(f.type))
  return list.some((f) => f.type === 'timeline') ? list : [FOLLOWING, ...list]
})
const showMerged = computed(() => settings.features.mergedFeed && mergedSources.value.length >= 2)
// まとめるフィードが変わったら作り直す
const mergedKey = computed(() => `merged:${mergedSources.value.map((f) => f.value).join(',')}`)

// ホームのタブにした検索 (ホームのみ)
const searchTabs = computed(() => (!props.all && settings.features.searchTabs ? settings.searchTabs : []))
const currentSearch = computed(() => searchTabs.value.find((q) => searchTabId(q) === tab.value) ?? null)

// 選んでいたタブが消えた (機能をオフにした・タブを外した) ときは先頭に戻す
watch([showMerged, searchTabs], () => {
  const exists =
    tabs.value.some((f) => f.id === tab.value) || (tab.value === MERGED_TAB_ID && showMerged.value) || Boolean(currentSearch.value)
  if (!exists) tab.value = tabs.value[0]?.id ?? null
})

function nameOf(f: SavedFeed) {
  if (f.type === 'timeline') return t('feeds.following')
  return feedName(f.value) ?? '…'
}

// フィード / リストの表示名を取得する
watch(
  tabs,
  (list) => {
    if (!tab.value && list.length) tab.value = list[0].id
    loadFeedNames(list).catch(() => undefined)
  },
  { immediate: true },
)
</script>

<style scoped>
.home-tabs {
  display: flex;
  align-items: center;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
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
