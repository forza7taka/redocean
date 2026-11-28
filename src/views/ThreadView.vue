<template>
  <div class="page">
    <PageHeader :title="$t('thread.title')" />
    <div v-if="loading" class="d-flex justify-center pa-8"><v-progress-circular indeterminate :aria-label="$t('common.loading')" /></div>
    <v-alert v-else-if="error" type="warning" variant="tonal" class="ma-4">{{ error }}</v-alert>
    <template v-else-if="thread">
      <div v-for="(p, i) in parents" :key="p.post?.uri ?? i">
        <PostItem v-if="p.$type === 'app.bsky.feed.defs#threadViewPost'" :post="p.post" in-thread thread-line @deleted="load" />
        <div v-else class="pa-4 text-medium-emphasis">
          {{ p.$type === 'app.bsky.feed.defs#blockedPost' ? $t('thread.blocked') : $t('thread.notFound') }}
        </div>
      </div>
      <div ref="mainEl">
        <PostItem :post="thread.post" main @deleted="onMainDeleted" />
      </div>
      <ThreadReplies v-if="thread.replies?.length" :replies="thread.replies" :sort="bsky.prefs?.threadViewPrefs?.sort ?? 'hotness'" @deleted="load" />
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import PostItem from '@/components/post/PostItem.vue'
import ThreadReplies from '@/components/post/ThreadReplies.vue'
import { useAgent } from '@/lib/agent'
import { useBskyStore } from '@/stores/bsky'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const bsky = useBskyStore()
const thread = ref(null)
const loading = ref(true)
const error = ref('')
const mainEl = ref(null)

// 親投稿をルートから順に並べる
const parents = computed(() => {
  const list = []
  let node = thread.value?.parent
  while (node) {
    list.unshift(node)
    node = node.parent
  }
  return list
})

async function load() {
  loading.value = !thread.value
  error.value = ''
  try {
    const { data } = await useAgent().getPostThread({ uri: route.params.uri, depth: 10, parentHeight: 30 })
    const tv = data.thread
    if (tv.$type === 'app.bsky.feed.defs#notFoundPost') {
      error.value = t('thread.notFound')
    } else if (tv.$type === 'app.bsky.feed.defs#blockedPost') {
      error.value = t('thread.blocked')
    } else {
      thread.value = tv
    }
  } catch (e) {
    error.value = e?.error === 'NotFound' ? t('thread.notFound') : (e?.message ?? String(e))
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
watch(() => route.params.uri, (v) => v && route.name === 'thread' && load())
</script>
