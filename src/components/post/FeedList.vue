<template>
  <div ref="root" class="feed-list">
    <div v-if="pendingCount" class="feed-list__pending">
      <v-btn color="primary" variant="flat" rounded="pill" prepend-icon="mdi-arrow-up" size="small" @click="onShowPending">
        {{ $t('feeds.newPosts', { n: pendingCount }) }}
      </v-btn>
    </div>
    <div v-if="reading.enabled.value && reading.unread.value.count > 0" class="feed-list__resume">
      <span class="text-body-small text-medium-emphasis">
        {{ $t(reading.unread.value.more ? 'feedReading.unreadMore' : 'feedReading.unread', { n: reading.unread.value.count }) }}
      </span>
      <v-btn variant="tonal" color="primary" size="small" prepend-icon="mdi-history" :loading="resuming" @click="resume">
        {{ $t('feedReading.resume') }}
      </v-btn>
    </div>
    <template v-for="(item, i) in visibleItems" :key="keyOf(item)">
      <div v-if="i > 0 && i === reading.dividerAt.value" ref="divider" class="feed-list__divider" tabindex="-1">
        <span>{{ $t('feedReading.readDivider') }}</span>
      </div>
      <PostItem
        :post="item.post"
        :reason="item.reason"
        :parent="parentOf(item)"
        :data-feed-key="readMarkerId ? keyOf(item) : undefined"
        hide-filtered
        @deleted="$emit('deleted', $event)"
      >
        <template v-if="$slots['item-footer']" #footer><slot name="item-footer" :item="item" /></template>
      </PostItem>
    </template>
    <p v-if="paused && !done" class="feed-list__paused text-body-small text-medium-emphasis">{{ $t('feedReading.paused') }}</p>
    <p v-else-if="guard.paused.value && !done" class="feed-list__paused text-body-small text-medium-emphasis">
      {{ $t('feedFilter.paused') }}
    </p>
    <InfiniteLoader
      :loading="loading"
      :done="done"
      :error="error"
      :empty="visibleItems.length === 0"
      :empty-text="emptyText"
      :auto="paused || guard.paused.value ? false : undefined"
      @load="onLoad"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { until } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import PostItem from './PostItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { feedItemKey as keyOf } from '@/lib/useFeed'
import { AppBskyFeedDefs } from '@atproto/api'
import type { BskyFeedViewPreference } from '@atproto/api'
import type { FeedViewPost, PostView } from '@/types'
import { isDomainMuted, mutedDomainsOf } from '@/lib/domainMute'
import { feedFilterPredicate } from '@/lib/feedFilter'
import { useAutoLoadGuard } from '@/lib/autoLoadGuard'
import type { FeedContentFilter } from '@/lib/feedFilter'
import { hasImageWithoutAlt } from '@/lib/post'
import { isSoftMutedItem, softMutedDids } from '@/lib/mutes'
import { hiddenReposterDids, isHiddenRepostItem, isQuotePost } from '@/lib/repostFilter'
import { useSettingsStore } from '@/stores/settings'
import { useAccountsStore } from '@/stores/accounts'
import { useReadMarker } from '@/lib/useReadMarker'
import { useToast } from '@/common/toast'

const settings = useSettingsStore()
const accounts = useAccountsStore()

function parentOf(item: FeedViewPost): PostView | null {
  const parent = item.reply?.parent
  return parent && AppBskyFeedDefs.isPostView(parent) ? parent : null
}

const props = withDefaults(
  defineProps<{
    items: FeedViewPost[]
    loading?: boolean
    done?: boolean
    error?: string | null
    emptyText?: string
    /** Following タイムラインの表示設定 (app.bsky.actor.defs#feedViewPref) */
    viewPrefs?: Partial<BskyFeedViewPreference> | null
    /** 保留中の新着件数 */
    pendingCount?: number
    /** 既読位置を覚えるときのキー (readMarkerId)。時系列のフィードだけで渡す */
    readMarkerId?: string | null
    /** 弱いミュートの相手を隠す (プロフィールの投稿一覧では隠さない) */
    softMute?: boolean
    /** ミュートしたドメインのリンクを含む投稿を隠す (#193。プロフィール・ブックマークなどでは隠さない) */
    domainMute?: boolean
    /** 「この人のリポストを隠す」にした人のリポストを隠す (#104。プロフィールの投稿一覧では隠さない) */
    hideReposters?: boolean
    /** 端末側の絞り込み (#172。画像だけ・リンクだけ・たまに投稿する人だけ) */
    contentFilter?: FeedContentFilter
  }>(),
  {
    error: null,
    emptyText: '',
    viewPrefs: null,
    pendingCount: 0,
    readMarkerId: null,
    softMute: true,
    domainMute: true,
    hideReposters: true,
    contentFilter: 'all',
  },
)
const emit = defineEmits(['load', 'deleted', 'showPending'])

const visibleItems = computed(() => {
  const p = props.viewPrefs
  const display = settings.display
  const seen = new Set<string>()
  const softMuted = props.softMute && settings.features.softMute ? softMutedDids(accounts.activeDid) : new Set<string>()
  // ドメインのミュート (#193): 自分の投稿は隠さない
  const mutedDomains = props.domainMute && settings.features.domainMute ? mutedDomainsOf(accounts.activeDid) : []
  // 人ごとにリポストを隠す (#104): 自分のリポスト・自分の投稿のリポストは隠さない
  const hiddenReposters = props.hideReposters && settings.features.repostFilter ? hiddenReposterDids(accounts.activeDid) : new Set<string>()
  // 絞り込み (#172)。「たまに投稿する人」は読み込んだ全体から数える
  const matches = feedFilterPredicate(settings.features.feedFilter ? props.contentFilter : 'all', props.items)
  return props.items.filter((item) => {
    if (!matches(item)) return false
    if (isSoftMutedItem(item, softMuted)) return false
    if (isHiddenRepostItem(item, hiddenReposters, accounts.activeDid)) return false
    if (item.post.author.did !== accounts.activeDid && isDomainMuted(item.post, mutedDomains)) return false
    const isRepost = item.reason?.$type === 'app.bsky.feed.defs#reasonRepost'
    const firstTime = !seen.has(item.post.uri)
    seen.add(item.post.uri)
    // 何人もリポストした投稿は最初の 1 回だけ表示する
    if (display.collapseDuplicateReposts && isRepost && !firstTime) return false
    if (display.hideNoAltImages && item.post.author.did !== accounts.activeDid && hasImageWithoutAlt(item.post)) return false
    if (!p) return true
    if (p.hideReposts && isRepost) return false
    if (p.hideReplies && item.reply && !isRepost) return false
    if (p.hideQuotePosts && isQuotePost(item.post)) return false
    return true
  })
})

// 絞り込み (#172) が効いているか。絞り込み中は隠れた投稿まで既読にしないよう、既読位置を使わない
const filterActive = computed(() => settings.features.feedFilter && props.contentFilter !== 'all')

// 既読位置 (TODO #64)
const { t } = useI18n()
const toast = useToast()
const root = ref<HTMLElement | null>(null)
const divider = ref<HTMLElement[]>([])
const reading = useReadMarker({
  id: () => (settings.display.markLastRead && props.readMarkerId && !filterActive.value ? props.readMarkerId : null),
  items: () => visibleItems.value,
  root,
})
/** 既読の投稿まで読み込んだので、自動の読み込みを止めている */
const paused = computed(() => settings.display.stopAtLastRead && reading.enabled.value && reading.dividerAt.value >= 0)
const resuming = ref(false)

// 絞り込みに合う投稿が続けて見つからないときは、自動の読み込みを止める (延々と取得し続けないように)。
// 無限スクロールがオフのときは数えない。読み込み直し (件数が減る) のあとは数え直す
const guard = useAutoLoadGuard({
  active: () => filterActive.value,
  auto: () => settings.features.infiniteScroll,
  loading: () => props.loading,
  shown: () => visibleItems.value.length,
  loaded: () => props.items.length,
})
watch(
  () => props.contentFilter,
  () => guard.reset(),
)

function onLoad() {
  // 止めているときの読み込みはボタンを押したもの。もう数回は自動で読み込む
  guard.resume()
  emit('load')
}

function onShowPending() {
  // 新着を表示したら、区切りをいまの既読位置に置き直す
  reading.markJump()
  reading.resetShown()
  emit('showPending')
}

/** 前回読んだ位置まで (なければ最大 10 ページ) 読み込み、区切りが画面の下の方に来るようスクロールする */
async function resume() {
  if (resuming.value) return
  resuming.value = true
  try {
    for (let page = 0; page < 10 && reading.dividerAt.value < 0 && !props.done && !props.error; page++) {
      emit('load')
      await nextTick()
      await until(() => props.loading).toBe(false, { timeout: 15_000 })
    }
    await nextTick()
    const el = divider.value[0]
    if (!el) {
      toast.info(t('feedReading.notFound'))
      return
    }
    reading.markJump()
    window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.7) })
    el.focus({ preventScroll: true })
  } finally {
    resuming.value = false
  }
}
</script>

<style scoped>
.feed-list__resume {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
  padding: 8px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.feed-list__divider {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 8px 16px;
  font-size: var(--font-size-14);
  font-weight: 700;
  color: rgb(var(--v-theme-primary));
}

.feed-list__divider::before,
.feed-list__divider::after {
  content: '';
  flex: 1;
  border-top: 2px solid currentcolor;
}

.feed-list__divider:focus-visible {
  outline: 2px solid currentcolor;
  outline-offset: -2px;
}

.feed-list__paused {
  margin: 16px 16px 0;
  text-align: center;
}

.feed-list__pending {
  position: sticky;
  top: 72px;
  z-index: 3;
  display: flex;
  justify-content: center;
  height: 0;
  overflow: visible;
}

.feed-list__pending .v-btn {
  margin-top: 8px;
  box-shadow: var(--elevation-2);
}
</style>
