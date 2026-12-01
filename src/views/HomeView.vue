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
      <v-menu v-if="filterAvailable" location="bottom end">
        <template #activator="{ props: menu }">
          <v-btn
            v-bind="menu"
            :icon="currentFilter === 'all' ? 'mdi-filter-variant' : 'mdi-filter'"
            :color="currentFilter === 'all' ? undefined : 'primary'"
            variant="text"
            :aria-label="$t('feedFilter.button', { name: $t(`feedFilter.options.${currentFilter}`) })"
          />
        </template>
        <!-- 選択状態は menuitemradio と aria-checked で伝える -->
        <v-list density="compact" role="menu" :aria-label="$t('feedFilter.title')">
          <v-list-item
            v-for="f in FEED_CONTENT_FILTERS"
            :key="f"
            role="menuitemradio"
            :aria-checked="currentFilter === f ? 'true' : 'false'"
            :title="$t(`feedFilter.options.${f}`)"
            :prepend-icon="currentFilter === f ? 'mdi-check' : 'mdi-blank'"
            :active="currentFilter === f"
            @click="setFilter(f)"
          />
        </v-list>
      </v-menu>
      <v-btn v-if="all" icon="mdi-cog-outline" variant="text" :to="{ name: 'customFeedSort' }" :aria-label="$t('feeds.manage')" />
    </div>
    <div v-if="filterAvailable && currentFilter !== 'all'" class="home-filter">
      <span class="home-filter__text" role="status">{{ $t(`feedFilter.active.${currentFilter}`) }}</span>
      <v-btn variant="text" size="small" color="primary" @click="setFilter('all')">{{ $t('feedFilter.clear') }}</v-btn>
    </div>
    <div v-if="!tabs.length && bsky.prefs" class="pa-6 text-center">
      <p>{{ $t('feeds.noSaved') }}</p>
      <v-btn class="mt-4" :to="{ name: 'customFeedList' }" variant="flat" color="primary">{{ $t('feeds.discover') }}</v-btn>
    </div>
    <keep-alive :max="5">
      <MergedFeedPane v-if="tab === MERGED_TAB_ID && showMerged" :key="mergedKey" :feeds="mergedSources" :filter="currentFilter" />
      <SearchFeedPane v-else-if="currentSearch" :key="searchTabId(currentSearch)" :q="currentSearch" />
      <SavedFeedPane v-else-if="current" :key="current.id" :feed="current" :filter="currentFilter" />
    </keep-alive>
  </div>
</template>

<script setup lang="ts">
import { useDisplay } from 'vuetify'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SavedFeedPane from '@/components/post/SavedFeedPane.vue'
import MergedFeedPane from '@/components/post/MergedFeedPane.vue'
import SearchFeedPane from '@/components/post/SearchFeedPane.vue'
import FeedViewMenu from '@/components/post/FeedViewMenu.vue'
import { feedViewKey } from '@/lib/repostFilter'
import { MERGED_TAB_ID } from '@/lib/mergedFeed'
import { FEED_CONTENT_FILTERS } from '@/lib/feedFilter'
import type { FeedContentFilter } from '@/lib/feedFilter'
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

// 端末側の絞り込み (#172)。タブごとに覚え、保存はしない (画面を開いている間だけ)。検索のタブには出さない
const filters = reactive<Record<string, FeedContentFilter>>({})
const filterKey = computed(() => (tab.value === MERGED_TAB_ID && showMerged.value ? MERGED_TAB_ID : (current.value?.id ?? null)))
const filterAvailable = computed(() => settings.features.feedFilter && !currentSearch.value && filterKey.value !== null)
const currentFilter = computed<FeedContentFilter>(() => (filterAvailable.value ? (filters[filterKey.value!] ?? 'all') : 'all'))

function setFilter(f: FeedContentFilter) {
  if (filterKey.value) filters[filterKey.value] = f
}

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

.home-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
  padding: 4px 8px 4px 16px;
  font-size: var(--font-size-14);
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.home-filter__text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.home-tabs .v-tabs {
  flex: 1;
  min-width: 0;
}
</style>
