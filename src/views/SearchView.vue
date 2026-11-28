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
    <SearchBuilder v-if="settings.features.searchBuilder" :initial="q" @search="search" />
    <section v-if="!q && settings.features.trends" class="trends" :aria-labelledby="`${uid}-trends`">
      <h2 :id="`${uid}-trends`" class="section-title px-4">{{ $t('search.trends') }}</h2>
      <div v-if="trendsLoading" class="d-flex justify-center pa-4">
        <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
      </div>
      <ol v-else class="trends__list">
        <li v-for="(trend, i) in trends" :key="trend.topic" class="trends__item">
          <router-link :to="trendRoute(trend)" class="trends__link">
            <span class="trends__rank" aria-hidden="true">{{ i + 1 }}</span>
            <span class="trends__body">
              <span class="trends__name">{{ trend.displayName }}</span>
              <span class="trends__meta text-medium-emphasis">
                {{ $t('search.trendPosts', { n: formatCount(trend.postCount, locale) }) }}
                <v-chip v-if="trend.status === 'hot'" size="x-small" color="error" variant="flat" class="ml-1">{{
                  $t('search.hot')
                }}</v-chip>
              </span>
            </span>
          </router-link>
        </li>
      </ol>
    </section>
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
      <div v-if="tab !== 'users' && (settings.features.searchMediaFilter || settings.features.searchTabs)" class="search-tools px-4 pt-2">
        <v-btn
          v-if="settings.features.searchMediaFilter"
          size="small"
          rounded="pill"
          :variant="mediaOnly ? 'flat' : 'outlined'"
          :color="mediaOnly ? 'primary' : undefined"
          :prepend-icon="mediaOnly ? 'mdi-check' : 'mdi-image-multiple-outline'"
          :aria-pressed="mediaOnly"
          @click="mediaOnly = !mediaOnly"
        >
          {{ $t('search.mediaOnly') }}
        </v-btn>
        <v-btn
          v-if="settings.features.searchTabs"
          size="small"
          rounded="pill"
          :variant="pinned ? 'flat' : 'outlined'"
          :color="pinned ? 'primary' : undefined"
          :prepend-icon="pinned ? 'mdi-check' : 'mdi-tab-plus'"
          :aria-pressed="pinned"
          @click="togglePinned"
        >
          {{ $t('feedsPlus.addTab') }}
        </v-btn>
      </div>
      <FeedList
        v-if="tab !== 'users'"
        :items="mediaOnly && settings.features.searchMediaFilter ? posts.items.value.filter((i) => hasMedia(i.post)) : posts.items.value"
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
import { computed, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AppBskyUnspeccedDefs } from '@atproto/api'
import type { RouteLocationRaw } from 'vue-router'
import { formatCount } from '@/lib/format'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import FeedList from '@/components/post/FeedList.vue'
import SearchBuilder from '@/components/common/SearchBuilder.vue'
import { addSearchTab, hasSearchTab, removeSearchTab, SEARCH_TABS_MAX } from '@/lib/searchTabs'
import { useToast } from '@/common/toast'
import { hasMedia } from '@/lib/post'
import { useSettingsStore } from '@/stores/settings'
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
const settings = useSettingsStore()
const uid = useId()
const { locale, t } = useI18n()
const toast = useToast()

// この検索をホームのタブにする
const pinned = computed(() => Boolean(q) && hasSearchTab(q))
function togglePinned() {
  if (pinned.value) {
    removeSearchTab(q)
    toast.success(t('feedsPlus.tabRemoved'))
  } else if (addSearchTab(q)) {
    toast.success(t('feedsPlus.tabAdded'))
  } else {
    toast.error(t('feedsPlus.tabsFull', { n: SEARCH_TABS_MAX }))
  }
}

// 検索語がないときはトレンド (app.bsky.unspecced.getTrends) を表示する
type Trend = AppBskyUnspeccedDefs.TrendView
const trends = ref<Trend[]>([])
const trendsLoading = ref(false)

/** トレンドのリンク (/profile/{did}/feed/{rkey}) をフィード画面へのルートに変換する */
function trendRoute(trend: Trend): RouteLocationRaw {
  const m = /^\/profile\/([^/]+)\/feed\/([^/?#]+)/.exec(trend.link)
  if (m) return { name: 'feed', params: { uri: `at://${m[1]}/app.bsky.feed.generator/${m[2]}` } }
  return { name: 'search', query: { q: trend.displayName } }
}

onMounted(async () => {
  if (q || !settings.features.trends) return
  trendsLoading.value = true
  try {
    const { data } = await useAgent().app.bsky.unspecced.getTrends({ limit: 10 })
    trends.value = data.trends
  } catch {
    // トレンドが取得できなくても検索は使える
  } finally {
    trendsLoading.value = false
  }
})

// 検索結果を画像・動画付きの投稿に絞る (端末側で絞り込む)
const mediaOnly = ref(false)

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

function search(value: string) {
  if (value && value !== q) router.push({ name: 'search', query: { q: value } })
}

function submit() {
  search((input.value ?? '').trim())
}

function load() {
  if (!q) return
  if (tab.value === 'users') users.reset()
  else posts.reset()
}

load()
watch(tab, load)
</script>

<style scoped>
.search-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.trends__list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.trends__link {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dads-divider);
  color: inherit !important;
  text-decoration: none !important;
}

.trends__link:hover .trends__name {
  text-decoration: underline;
}

.trends__rank {
  min-width: 1.5em;
  font-weight: 700;
  color: var(--dads-text-sub);
}

.trends__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.trends__name {
  font-weight: 700;
  overflow-wrap: anywhere;
}

.trends__meta {
  font-size: var(--font-size-14);
}
</style>
