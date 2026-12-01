<template>
  <div class="page">
    <PageHeader :title="$t('thread.title')">
      <template v-if="showReader" #actions>
        <v-btn
          icon="mdi-book-open-page-variant-outline"
          variant="text"
          :to="{ name: 'threadReader', params: { uri } }"
          :aria-label="$t('threadReader.open')"
          :title="$t('threadReader.open')"
        />
      </template>
    </PageHeader>
    <div v-if="loading" class="d-flex justify-center pa-8"><v-progress-circular indeterminate :aria-label="$t('common.loading')" /></div>
    <v-alert v-else-if="error" type="warning" variant="tonal" class="ma-4">{{ error }}</v-alert>
    <template v-else-if="thread">
      <div ref="parentsEl">
        <div v-for="(p, i) in parents" :key="AppBskyFeedDefs.isThreadViewPost(p) ? p.post.uri : i">
          <PostItem v-if="AppBskyFeedDefs.isThreadViewPost(p)" :post="p.post" in-thread thread-line @deleted="load" />
          <div v-else class="pa-4 text-medium-emphasis">
            {{ AppBskyFeedDefs.isBlockedPost(p) ? $t('thread.blocked') : $t('thread.notFound') }}
          </div>
        </div>
      </div>
      <div ref="mainEl">
        <PostItem :post="thread.post" main @deleted="onMainDeleted" />
      </div>
      <ThreadReplies
        v-if="thread.replies?.length"
        :replies="thread.replies"
        :sort="bsky.prefs?.threadViewPrefs?.sort ?? 'hotness'"
        @deleted="load"
      />
    </template>
    <v-btn
      v-if="showTopButton"
      icon="mdi-arrow-collapse-up"
      class="thread-top-fab"
      :class="`thread-top-fab--${settings.handed}`"
      :aria-label="$t('thread.toTop')"
      :title="$t('thread.toTop')"
      @click="goToTop"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AppBskyFeedDefs } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import PostItem from '@/components/post/PostItem.vue'
import ThreadReplies from '@/components/post/ThreadReplies.vue'
import { useAgent } from '@/lib/agent'
import { paramString } from '@/lib/uri'
import { hasSelfThread } from '@/lib/threadReader'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { asError } from '@/types'
import type { ThreadViewPost } from '@/types'

type ParentNode = NonNullable<ThreadViewPost['parent']>

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const bsky = useBskyStore()
const settings = useSettingsStore()
// KeepAlive で画面ごとにインスタンスが分かれるため、URI は生成時に一度だけ読む
// (route を監視すると、キャッシュ中の別スレッド画面まで読み込み直してしまう)
const uri = paramString(route.params.uri)
const thread = ref<ThreadViewPost | null>(null)
const loading = ref(true)
const error = ref('')
const mainEl = ref<HTMLElement | null>(null)
const parentsEl = ref<HTMLElement | null>(null)

// 親投稿をルートから順に並べる
const parents = computed(() => {
  const list: ParentNode[] = []
  let node: ParentNode | undefined = thread.value?.parent
  while (node) {
    list.unshift(node)
    node = AppBskyFeedDefs.isThreadViewPost(node) ? node.parent : undefined
  }
  return list
})

// スレッドの通し読み (#167): 作者の連投があるときだけ入口を出す
const showReader = computed(() => settings.features.threadReader && hasSelfThread(thread.value))

async function load() {
  loading.value = !thread.value
  error.value = ''
  try {
    const { data } = await useAgent().getPostThread({ uri, depth: 10, parentHeight: 30 })
    const tv = data.thread
    if (AppBskyFeedDefs.isThreadViewPost(tv)) {
      thread.value = tv
    } else if (AppBskyFeedDefs.isBlockedPost(tv)) {
      error.value = t('thread.blocked')
    } else {
      error.value = t('thread.notFound')
    }
  } catch (e) {
    const err = asError(e)
    error.value = err.error === 'NotFound' ? t('thread.notFound') : (err.message ?? String(e))
  } finally {
    loading.value = false
    await nextTick()
    if (parents.value.length) mainEl.value?.scrollIntoView({ block: 'start' })
  }
}

// #129 親投稿があり、先頭の投稿が画面より上にあるときだけ「先頭の投稿へ」を出す
// (スレッドを開くと返信先の投稿までスクロールするため、見出しではなく画面に浮かせて置く)
const scrolledDown = ref(false)
const showTopButton = computed(
  () => settings.features.threadTopButton && !loading.value && !error.value && parents.value.length > 0 && scrolledDown.value,
)

function onScroll() {
  scrolledDown.value = window.scrollY > 200
}

/** 先頭の投稿へスクロールし、キーボード操作でも続きから読めるようにフォーカスを移す */
function goToTop() {
  // 削除などで読み込み直しても取り違えないよう、押したときに先頭の要素を取る
  const el = parentsEl.value?.firstElementChild
  if (!(el instanceof HTMLElement)) return
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
  el.focus({ preventScroll: true })
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

function onMainDeleted() {
  router.back()
}

// KeepAlive で隠れている間はスクロールを見ない (同じ関数の登録は重複しない)
function watchScroll() {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
}

onMounted(() => {
  watchScroll()
  load()
})
onActivated(watchScroll)
onDeactivated(() => window.removeEventListener('scroll', onScroll))
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<style scoped>
.thread-top-fab {
  position: fixed !important;
  bottom: 160px;
  z-index: 1005;
  box-shadow: var(--elevation-3) !important;
}

.thread-top-fab--right {
  right: 28px;
}

.thread-top-fab--left {
  left: 28px;
}

@media (width >= 840px) {
  .thread-top-fab {
    bottom: 104px;
  }
}
</style>
