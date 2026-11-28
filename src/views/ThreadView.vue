<template>
  <div class="page">
    <PageHeader :title="$t('thread.title')" />
    <div v-if="loading" class="d-flex justify-center pa-8"><v-progress-circular indeterminate :aria-label="$t('common.loading')" /></div>
    <v-alert v-else-if="error" type="warning" variant="tonal" class="ma-4">{{ error }}</v-alert>
    <template v-else-if="thread">
      <div v-for="(p, i) in parents" :key="AppBskyFeedDefs.isThreadViewPost(p) ? p.post.uri : i">
        <PostItem v-if="AppBskyFeedDefs.isThreadViewPost(p)" :post="p.post" in-thread thread-line @deleted="load" />
        <div v-else class="pa-4 text-medium-emphasis">
          {{ AppBskyFeedDefs.isBlockedPost(p) ? $t('thread.blocked') : $t('thread.notFound') }}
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
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AppBskyFeedDefs } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import PostItem from '@/components/post/PostItem.vue'
import ThreadReplies from '@/components/post/ThreadReplies.vue'
import { useAgent } from '@/lib/agent'
import { paramString } from '@/lib/uri'
import { useBskyStore } from '@/stores/bsky'
import { asError } from '@/types'
import type { ThreadViewPost } from '@/types'

type ParentNode = NonNullable<ThreadViewPost['parent']>

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const bsky = useBskyStore()
// KeepAlive で画面ごとにインスタンスが分かれるため、URI は生成時に一度だけ読む
// (route を監視すると、キャッシュ中の別スレッド画面まで読み込み直してしまう)
const uri = paramString(route.params.uri)
const thread = ref<ThreadViewPost | null>(null)
const loading = ref(true)
const error = ref('')
const mainEl = ref<HTMLElement | null>(null)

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

function onMainDeleted() {
  router.back()
}

onMounted(load)
</script>
