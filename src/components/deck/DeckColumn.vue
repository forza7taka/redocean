<template>
  <section class="deck-column" :aria-labelledby="headingId">
    <header class="deck-column__header">
      <v-icon :icon="icon" size="small" class="deck-column__type-icon" aria-hidden="true" />
      <h2 :id="headingId" class="deck-column__title">{{ title }}</h2>
      <v-btn icon="mdi-refresh" variant="text" size="small" :aria-label="$t('deck.refresh', { name: title })" @click="content?.reload()" />
      <v-menu location="bottom end">
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" icon="mdi-dots-vertical" variant="text" size="small" :aria-label="$t('deck.columnMenu', { name: title })" />
        </template>
        <v-list density="compact">
          <v-list-item prepend-icon="mdi-arrow-left" :title="$t('deck.moveLeft')" :disabled="first" @click="$emit('move', -1)" />
          <v-list-item prepend-icon="mdi-arrow-right" :title="$t('deck.moveRight')" :disabled="last" @click="$emit('move', 1)" />
          <template v-if="showWidth">
            <v-list-item
              v-for="w in DECK_WIDTHS"
              :key="w"
              :title="`${$t('deck.width')}: ${$t(`deck.widths.${w}`)}`"
              :prepend-icon="column.width === w ? 'mdi-check' : 'mdi-arrow-expand-horizontal'"
              :active="column.width === w"
              @click="$emit('width', w)"
            />
          </template>
          <v-list-item prepend-icon="mdi-delete-outline" :title="$t('deck.remove')" base-color="error" @click="$emit('remove')" />
        </v-list>
      </v-menu>
    </header>
    <!-- 機能をオフにしたあとに残った列 (ブックマーク・チャット) は取得せず、案内だけを出す -->
    <div v-if="!enabled" class="deck-column__body deck-column__off">
      <p>{{ $t('deck.featureOff') }}</p>
      <v-btn class="mt-4" :to="{ name: 'settings' }" variant="tonal" color="primary">{{ $t('deck.openSettings') }}</v-btn>
    </div>
    <DeckNotificationsColumn v-else-if="column.type === 'notifications'" ref="content" />
    <DeckChatColumn v-else-if="column.type === 'chat'" ref="content" />
    <DeckFeedColumn v-else ref="content" :column="column" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import DeckFeedColumn from './DeckFeedColumn.vue'
import DeckNotificationsColumn from './DeckNotificationsColumn.vue'
import DeckChatColumn from './DeckChatColumn.vue'
import { DECK_WIDTHS, deckTypeEnabled } from '@/lib/deck'
import { useSettingsStore } from '@/stores/settings'
import type { DeckColumn, DeckWidth } from '@/lib/deck'

const props = defineProps<{
  column: DeckColumn
  title: string
  first?: boolean
  last?: boolean
  /** 幅の切り替えを出すか (スマートフォンでは 1 列ずつ全幅で表示するため出さない) */
  showWidth?: boolean
}>()
defineEmits<{ move: [delta: -1 | 1]; width: [width: DeckWidth]; remove: [] }>()

const settings = useSettingsStore()
const enabled = computed(() => deckTypeEnabled(props.column.type, settings.features))
const content = ref<{ reload: () => Promise<void> } | null>(null)
const headingId = computed(() => `deck-column-${props.column.id}`)

const ICONS: Record<DeckColumn['type'], string> = {
  timeline: 'mdi-home-outline',
  feed: 'mdi-pound',
  list: 'mdi-format-list-bulleted',
  notifications: 'mdi-bell-outline',
  author: 'mdi-account-outline',
  search: 'mdi-magnify',
  likes: 'mdi-heart-outline',
  bookmarks: 'mdi-bookmark-outline',
  chat: 'mdi-message-outline',
  media: 'mdi-image-multiple-outline',
}
const icon = computed(() => ICONS[props.column.type])
</script>

<style scoped>
.deck-column {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  background: rgb(var(--v-theme-surface));
  border-right: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.deck-column__header {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 48px;
  padding: 0 4px 0 12px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.deck-column__type-icon {
  flex-shrink: 0;
}

.deck-column__title {
  flex: 1;
  min-width: 0;
  margin: 0 4px;
  font-size: var(--font-size-16, 1rem);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deck-column :deep(.deck-column__body) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;

  /* 中の絶対配置 (sr-only など) を列の中に閉じ込める (ページ全体が伸びないように) */
  position: relative;
}

/* 空の案内が列の端に付かないようにする */
.deck-column :deep(.infinite-loader) {
  padding-inline: 16px;
  text-align: center;
}

.deck-column__off {
  padding: 24px 16px;
  text-align: center;
}

/* 新着ボタンは列の上端に重ねる */
.deck-column :deep(.feed-list__pending) {
  top: 0;
}
</style>
