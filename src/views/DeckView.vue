<template>
  <div class="deck" :class="{ 'deck--single': !mdAndUp }">
    <h1 class="sr-only">{{ $t('deck.title') }}</h1>
    <div v-if="!settings.features.deck" class="pa-6 text-center">
      <p>{{ $t('deck.disabled') }}</p>
      <v-btn class="mt-4" :to="{ name: 'settings' }" variant="flat" color="primary">{{ $t('deck.openSettings') }}</v-btn>
    </div>
    <template v-else>
      <div class="deck__toolbar">
        <!-- スマートフォンでは 1 列ずつ表示し、タブで列を切り替える -->
        <v-tabs
          v-if="!mdAndUp && columns.length"
          v-model="activeId"
          density="comfortable"
          class="deck__tabs"
          :aria-label="$t('deck.columns')"
        >
          <v-tab v-for="c in columns" :key="c.id" :value="c.id">{{ titleOf(c) }}</v-tab>
        </v-tabs>
        <v-spacer v-else />
        <v-btn
          v-if="mdAndUp"
          prepend-icon="mdi-plus"
          variant="text"
          color="primary"
          :disabled="full"
          :aria-describedby="full ? 'deck-full' : undefined"
          @click="adding = true"
        >
          {{ $t('deck.add') }}
        </v-btn>
        <v-btn
          v-else
          icon="mdi-plus"
          variant="text"
          color="primary"
          :disabled="full"
          :aria-label="$t('deck.add')"
          :aria-describedby="full ? 'deck-full' : undefined"
          @click="adding = true"
        />
        <span v-if="full" id="deck-full" class="sr-only">{{ $t('deck.maxReached', { n: DECK_MAX_COLUMNS }) }}</span>
      </div>
      <div v-if="!columns.length" class="pa-6 text-center">
        <p>{{ $t('deck.empty') }}</p>
        <v-btn class="mt-4" prepend-icon="mdi-plus" variant="flat" color="primary" @click="adding = true">{{ $t('deck.add') }}</v-btn>
      </div>
      <div v-else class="deck__columns">
        <DeckColumnView
          v-for="(c, i) in columns"
          v-show="mdAndUp || c.id === activeId"
          :key="c.id"
          :column="c"
          :title="titleOf(c)"
          :first="i === 0"
          :last="i === columns.length - 1"
          :show-width="mdAndUp"
          :style="mdAndUp ? { width: `${DECK_WIDTH_PX[c.width]}px` } : null"
          class="deck__column"
          @move="(d: -1 | 1) => move(c.id, d)"
          @width="(w: DeckWidth) => setWidth(c.id, w)"
          @remove="removeColumn(c.id)"
        />
      </div>
      <DeckAddDialog v-model="adding" :columns="columns" @add="addColumn" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { useI18n } from 'vue-i18n'
import DeckColumnView from '@/components/deck/DeckColumn.vue'
import DeckAddDialog from '@/components/deck/DeckAddDialog.vue'
import { DECK_MAX_COLUMNS, DECK_WIDTH_PX, defaultColumns, mediaSourceKind, moveColumn, sanitizeColumns } from '@/lib/deck'
import type { DeckColumn, DeckWidth } from '@/lib/deck'
import { feedName, loadFeedNames } from '@/lib/feedNames'
import { useToast } from '@/common/toast'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'

defineOptions({ name: 'DeckView' })

const { mdAndUp } = useDisplay()
const { t } = useI18n()
const toast = useToast()
const settings = useSettingsStore()
const accounts = useAccountsStore()
// 画面はアカウントごとに作り直される (App.vue の keep-alive の key) ため、開いたときのアカウントで固定する
const did = accounts.activeDid ?? ''

// 保存済みの列は検証してから使う (初めて開いたときは Following と通知の 2 列)
if (did && !settings.deck[did]) settings.deck[did] = defaultColumns()
const columns = computed<DeckColumn[]>(() => sanitizeColumns(settings.deck[did] ?? []))
const full = computed(() => columns.value.length >= DECK_MAX_COLUMNS)
const adding = ref(false)
const activeId = ref<string | null>(null)

function save(list: DeckColumn[]) {
  if (did) settings.deck[did] = list
}

function addColumn(col: DeckColumn) {
  if (full.value) return
  save([...columns.value, col])
  activeId.value = col.id
}

function removeColumn(id: string) {
  const list = columns.value
  const index = list.findIndex((c) => c.id === id)
  const rest = list.filter((c) => c.id !== id)
  save(rest)
  if (activeId.value === id) activeId.value = rest[Math.min(index, rest.length - 1)]?.id ?? null
  toast.info(t('deck.removed'))
}

function move(id: string, delta: -1 | 1) {
  save(moveColumn(columns.value, id, delta))
}

function setWidth(id: string, width: DeckWidth) {
  save(columns.value.map((c) => (c.id === id ? { ...c, width } : c)))
}

function titleOf(c: DeckColumn): string {
  switch (c.type) {
    case 'timeline':
      return t('feeds.following')
    case 'notifications':
      return t('deck.types.notifications')
    case 'feed':
    case 'list':
      return feedName(c.uri ?? '') ?? '…'
    case 'author':
      return t('deck.authorTitle', { actor: c.actor })
    case 'search':
      return t('deck.searchTitle', { q: c.query })
    case 'likes':
      return t('deck.types.likes')
    case 'bookmarks':
      return t('nav.bookmarks')
    case 'chat':
      return t('nav.chat')
    case 'media': {
      const kind = mediaSourceKind(c)
      const name =
        kind === 'timeline'
          ? t('feeds.following')
          : kind === 'author'
            ? t('deck.authorTitle', { actor: c.actor })
            : (feedName(c.uri ?? '') ?? '…')
      return t('deck.mediaTitle', { name })
    }
  }
}

watch(
  columns,
  (list) => {
    if (!list.some((c) => c.id === activeId.value)) activeId.value = list[0]?.id ?? null
    const feeds = list
      .filter((c) => (c.type === 'feed' || c.type === 'list' || c.type === 'media') && c.uri)
      .map((c) => ({ id: c.id, type: c.type === 'media' ? mediaSourceKind(c) : c.type, value: c.uri!, pinned: false }))
    loadFeedNames(feeds).catch(() => undefined)
  },
  { immediate: true },
)
</script>

<style scoped>
.deck {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - var(--v-layout-top, 64px) - var(--v-layout-bottom, 0px));
  min-height: 320px;
}

.deck__toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 48px;
  padding: 0 8px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
  background: rgb(var(--v-theme-surface));
}

.deck__tabs {
  flex: 1;
  min-width: 0;
}

.deck__columns {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: auto hidden;
  position: relative;
}

.deck__column {
  flex: 0 0 auto;
}

.deck--single .deck__column {
  flex: 1 1 auto;
  width: 100%;
  border-right: 0;
}
</style>
