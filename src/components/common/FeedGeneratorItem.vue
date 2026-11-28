<template>
  <div class="feed-gen">
    <v-avatar rounded="lg" size="48" color="surface-variant">
      <v-img v-if="feed.avatar" :src="feed.avatar" alt="" cover />
      <v-icon v-else icon="mdi-rss" />
    </v-avatar>
    <div class="feed-gen__body">
      <router-link :to="{ name: 'feed', params: { uri: feed.uri } }" class="font-weight-bold">{{ feed.displayName }}</router-link>
      <div class="text-body-small text-medium-emphasis">
        {{ $t('feeds.by', { handle: feed.creator.handle }) }} · <v-icon icon="mdi-heart" size="12" />
        {{ formatCount(feed.likeCount, locale) }}
      </div>
      <p v-if="feed.description" class="feed-gen__desc">{{ feed.description }}</p>
    </div>
    <div v-if="$slots.default" class="feed-gen__actions"><slot /></div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatCount } from '@/lib/format'

defineProps({
  /** app.bsky.feed.defs#generatorView */
  feed: { type: Object, required: true },
})
const { locale } = useI18n()
</script>

<style scoped>
.feed-gen {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.feed-gen__body {
  flex: 1 1 0;
  min-width: 0;
}

.feed-gen__actions {
  flex: 0 0 auto;
}

/* 狭い画面では操作ボタンを説明の下に横並びで置く */
@media (width < 600px) {
  .feed-gen__actions {
    flex-basis: 100%;
    padding-left: 60px;
  }

  .feed-gen__actions > :deep(div) {
    flex-direction: row !important;
    flex-wrap: wrap;
  }
}

.feed-gen__desc {
  margin: 4px 0 0;
  font-size: 0.875rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
