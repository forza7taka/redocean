<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('threadReader.title')">
      <template #actions>
        <v-btn
          icon="mdi-forum-outline"
          variant="text"
          :to="threadRoute(uri)"
          :aria-label="$t('threadReader.openThread')"
          :title="$t('threadReader.openThread')"
        />
      </template>
    </PageHeader>

    <v-alert v-if="!settings.features.threadReader" type="info" variant="tonal" class="ma-4">
      {{ $t('threadReader.disabled') }}
      <div class="reader__actions">
        <v-btn variant="text" :to="{ name: 'settings' }">{{ $t('deck.openSettings') }}</v-btn>
      </div>
    </v-alert>
    <div v-else-if="loading" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
    </div>
    <v-alert v-else-if="error" type="warning" variant="tonal" class="ma-4">
      {{ error }}
      <div class="reader__actions">
        <v-btn variant="text" @click="load">{{ $t('threadReader.retry') }}</v-btn>
      </div>
    </v-alert>
    <article v-else-if="result && author" class="reader" aria-labelledby="reader-author">
      <header class="reader__author">
        <UserAvatar :profile="author" :size="48" />
        <router-link id="reader-author" :to="profileRoute(author.handle)" class="reader__name">
          <span class="d-block text-truncate font-weight-bold">{{ author.displayName || author.handle }}</span>
          <span class="d-block text-truncate text-medium-emphasis">@{{ author.handle }}</span>
        </router-link>
      </header>
      <p class="reader__summary text-body-small text-medium-emphasis">
        {{ $t('threadReader.count', { n: result.posts.length }) }}
      </p>
      <v-alert v-if="result.headCut" type="info" variant="tonal" density="compact" class="mb-3">{{ $t('threadReader.headCut') }}</v-alert>
      <v-alert v-if="result.branched" type="info" variant="tonal" density="compact" class="mb-3">{{ $t('threadReader.branched') }}</v-alert>

      <section v-for="(p, i) in parts" :key="p.post.uri" class="reader__part" :aria-label="$t('threadReader.part', { n: i + 1 })">
        <ContentWarning :ui="p.viewUi" allow-filter>
          <RichTextView v-if="p.text" :text="p.text" :facets="p.facets" :lang="p.lang" class="reader__text" />
          <PostEmbed v-if="p.post.embed" :embed="p.post.embed" :media-ui="p.mediaUi" />
        </ContentWarning>
        <router-link :to="threadRoute(p.post.uri)" class="reader__meta">
          {{ i + 1 }} / {{ parts.length }} ·
          <time :datetime="p.createdAt">{{ formatFullDate(p.createdAt, locale) }}</time>
        </router-link>
      </section>

      <v-alert v-if="result.incomplete" type="warning" variant="tonal" density="compact" class="mt-3">
        {{ $t('threadReader.incomplete') }}
        <div class="reader__actions">
          <v-btn variant="text" @click="load">{{ $t('threadReader.retry') }}</v-btn>
          <v-btn variant="text" :to="threadRoute(lastUri)">{{ $t('threadReader.continue') }}</v-btn>
        </div>
      </v-alert>
      <v-alert v-if="result.truncated" type="info" variant="tonal" density="compact" class="mt-3">
        {{ $t('threadReader.truncated', { n: result.posts.length }) }}
        <div class="reader__actions">
          <v-btn variant="text" :to="threadRoute(lastUri)">{{ $t('threadReader.continue') }}</v-btn>
        </div>
      </v-alert>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import ContentWarning from '@/components/post/ContentWarning.vue'
import RichTextView from '@/components/post/RichTextView.vue'
import PostEmbed from '@/components/post/PostEmbed.vue'
import { useAgent } from '@/lib/agent'
import { formatFullDate } from '@/lib/format'
import { postModeration, uiOf } from '@/lib/moderation'
import { recordOf } from '@/lib/post'
import { loadThreadReader, ThreadReaderError } from '@/lib/threadReader'
import type { ThreadReaderResult } from '@/lib/threadReader'
import { paramString, profileRoute, threadRoute } from '@/lib/uri'
import { useSettingsStore } from '@/stores/settings'
import { asError } from '@/types'

// スレッドの通し読み (#167): 作者の連投だけを、本文と画像の順に 1 つの文章として並べる
const route = useRoute()
const { t, locale } = useI18n()
const settings = useSettingsStore()
// KeepAlive で画面ごとにインスタンスが分かれるため、URI は生成時に一度だけ読む
const uri = paramString(route.params.uri)
const result = ref<ThreadReaderResult | null>(null)
const loading = ref(true)
const error = ref('')

const author = computed(() => result.value?.posts[0]?.author ?? null)
const lastUri = computed(() => result.value?.posts.at(-1)?.uri ?? uri)
const parts = computed(() =>
  (result.value?.posts ?? []).map((post) => {
    const record = recordOf(post)
    const decision = postModeration(post)
    return {
      post,
      text: record?.text ?? '',
      facets: record?.facets,
      lang: record?.langs?.[0],
      createdAt: record?.createdAt ?? post.indexedAt,
      viewUi: uiOf(decision, 'contentView'),
      mediaUi: uiOf(decision, 'contentMedia'),
    }
  }),
)

let loaded = false

async function load() {
  loaded = true
  loading.value = true
  error.value = ''
  try {
    const agent = useAgent()
    result.value = await loadThreadReader(async (target, opts) => (await agent.getPostThread({ uri: target, ...opts })).data.thread, uri)
  } catch (e) {
    if (e instanceof ThreadReaderError) error.value = t(e.reason === 'blocked' ? 'thread.blocked' : 'thread.notFound')
    else {
      const err = asError(e)
      error.value = err.error === 'NotFound' ? t('thread.notFound') : (err.message ?? String(e))
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (settings.features.threadReader) load()
  else loading.value = false
})
// 機能をオフで開いたあとにオンにしたら読み込む
watch(
  () => settings.features.threadReader,
  (on) => {
    if (on && !loaded) load()
  },
)
</script>

<style scoped>
.reader {
  padding: 16px;
}

.reader__author {
  display: flex;
  gap: 12px;
  align-items: center;
}

.reader__name {
  flex: 1;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.reader__name:hover .font-weight-bold {
  text-decoration: underline;
}

.reader__summary {
  margin: 8px 0 12px;
}

.reader__part {
  padding: 4px 0 12px;
}

.reader__part + .reader__part {
  padding-top: 12px;
  border-top: 1px dashed var(--dads-divider);
}

.reader__text {
  font-size: var(--font-size-17, 1.0625rem);
  line-height: 1.8;
}

.reader__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.reader__meta {
  display: inline-block;
  margin-top: 6px;
  font-size: var(--font-size-14);
  color: inherit;
  opacity: 0.75;
  text-decoration: none;
}

.reader__meta:hover {
  text-decoration: underline;
}
</style>
