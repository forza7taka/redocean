<template>
  <v-dialog :model-value="modelValue" max-width="480" @update:model-value="$emit('update:modelValue', $event)">
    <v-card>
      <v-card-title class="deck-add__title">{{ $t('deck.addTitle') }}</v-card-title>
      <v-form @submit.prevent="submit">
        <v-card-text>
          <v-radio-group v-model="type" :label="$t('deck.type')" hide-details class="mb-4">
            <v-radio v-for="ty in TYPES" :key="ty" :value="ty" :label="$t(`deck.types.${ty}`)" />
          </v-radio-group>
          <v-radio-group v-if="type === 'media'" v-model="mediaSource" :label="$t('deck.mediaSource')" hide-details class="mb-4">
            <v-radio value="timeline" :label="$t('deck.types.timeline')" />
            <v-radio value="feed" :label="$t('deck.types.feed')" />
            <v-radio value="author" :label="$t('deck.types.author')" />
          </v-radio-group>
          <template v-if="sourceKind === 'feed'">
            <v-select
              v-if="feedOptions.length"
              v-model="feed"
              :items="feedOptions"
              :label="$t('deck.feed')"
              :error-messages="error"
              variant="outlined"
            />
            <p v-else class="text-medium-emphasis">{{ $t('deck.noSavedFeeds') }}</p>
          </template>
          <v-text-field
            v-else-if="sourceKind === 'author'"
            v-model="actor"
            :label="$t('deck.actor')"
            :hint="$t('deck.actorHint')"
            persistent-hint
            :error-messages="error"
            variant="outlined"
            autocapitalize="off"
            autocomplete="off"
            spellcheck="false"
          />
          <template v-else-if="type === 'search'">
            <v-text-field
              v-model="query"
              :label="$t('deck.query')"
              :error-messages="error"
              :maxlength="DECK_MAX_QUERY"
              variant="outlined"
              autocomplete="off"
            />
            <v-radio-group v-model="sort" :label="$t('deck.sort')" inline hide-details>
              <v-radio value="latest" :label="$t('deck.sortLatest')" />
              <v-radio value="top" :label="$t('deck.sortTop')" />
            </v-radio-group>
          </template>
          <p v-if="error && sourceKind === null" class="text-error" role="alert">{{ error }}</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
          <v-btn type="submit" color="primary" variant="flat" :disabled="sourceKind === 'feed' && !feedOptions.length">{{
            $t('deck.add')
          }}</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DECK_MAX_QUERY, deckTypeEnabled, newColumnId, normalizeActor, normalizeQuery, sameColumn } from '@/lib/deck'
import type { DeckColumn, DeckColumnType, DeckSearchSort } from '@/lib/deck'
import { feedName, loadFeedNames } from '@/lib/feedNames'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'

const props = defineProps<{ modelValue: boolean; columns: readonly DeckColumn[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; add: [column: DeckColumn] }>()
const { t } = useI18n()
const bsky = useBskyStore()
const settings = useSettingsStore()

// 'list' は保存したフィードの選択肢に含める。ブックマーク・チャットは機能がオンのときだけ選べる
const ALL_TYPES: DeckColumnType[] = ['timeline', 'notifications', 'feed', 'author', 'search', 'likes', 'bookmarks', 'chat', 'media']
const TYPES = computed(() => ALL_TYPES.filter((ty) => deckTypeEnabled(ty, settings.features)))
const type = ref<DeckColumnType>('timeline')
/** 画像だけの列の元 */
const mediaSource = ref<'timeline' | 'feed' | 'author'>('timeline')
/** 入力欄の種類 (画像だけの列は元に合わせる)。入力がいらない種類は null */
const sourceKind = computed<'feed' | 'author' | 'search' | null>(() => {
  const ty = type.value === 'media' ? mediaSource.value : type.value
  return ty === 'feed' || ty === 'author' || ty === 'search' ? ty : null
})
const feed = ref<string | null>(null)
const actor = ref('')
const query = ref('')
const sort = ref<DeckSearchSort>('latest')
const error = ref('')

const savedFeeds = computed(() => bsky.savedFeeds.filter((f) => f.type === 'feed' || f.type === 'list'))
const feedOptions = computed(() =>
  savedFeeds.value.map((f) => ({ value: `${f.type}|${f.value}`, title: feedName(f.value) ?? f.value.split('/').pop() ?? f.value })),
)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    error.value = ''
    // 選んでいた種類が使えなくなっていたら (機能をオフにした) 先頭に戻す
    if (!TYPES.value.includes(type.value)) type.value = 'timeline'
    loadFeedNames(savedFeeds.value).catch(() => undefined)
  },
)
watch([type, feed, actor, query, mediaSource], () => (error.value = ''))
// 開いている間に機能をオフにしたら、選べなくなった種類から先頭に戻す
watch(TYPES, (list) => {
  if (!list.includes(type.value)) type.value = 'timeline'
})

function build(): DeckColumn | null {
  const base = { id: newColumnId(), width: 'medium' as const }
  if (!deckTypeEnabled(type.value, settings.features)) {
    // ダイアログを開いたまま機能をオフにした (別のタブなど)。先頭の種類に戻して知らせる
    type.value = 'timeline'
    error.value = t('deck.featureOff')
    return null
  }
  if (type.value === 'media') {
    if (mediaSource.value === 'timeline') return { ...base, type: 'media' }
    const src = buildSource()
    if (!src) return null
    return { ...base, type: 'media', ...(src.uri ? { uri: src.uri } : {}), ...(src.actor ? { actor: src.actor } : {}) }
  }
  switch (type.value) {
    case 'timeline':
    case 'notifications':
    case 'likes':
    case 'bookmarks':
    case 'chat':
      return { ...base, type: type.value }
    case 'feed':
    case 'author': {
      const src = buildSource()
      if (!src) return null
      return src.uri
        ? { ...base, type: src.kind === 'list' ? 'list' : 'feed', uri: src.uri }
        : { ...base, type: 'author', actor: src.actor }
    }
    case 'search': {
      const value = normalizeQuery(query.value)
      if (!value) {
        error.value = t('deck.queryInvalid', { n: DECK_MAX_QUERY })
        return null
      }
      return { ...base, type: 'search', query: value, sort: sort.value }
    }
    default:
      return null
  }
}

/** フィード / リスト、またはユーザーの入力を読む (不正ならエラーを出して null) */
function buildSource():
  { kind: 'feed' | 'list'; uri: string; actor?: undefined } | { kind: 'author'; actor: string; uri?: undefined } | null {
  if (sourceKind.value === 'feed') {
    const [kind, uri] = (feed.value ?? '').split('|')
    if (!uri) {
      error.value = t('common.required')
      return null
    }
    return { kind: kind === 'list' ? 'list' : 'feed', uri }
  }
  const value = normalizeActor(actor.value)
  if (!value) {
    error.value = t('deck.actorInvalid')
    return null
  }
  return { kind: 'author', actor: value }
}

function submit() {
  const col = build()
  if (!col) return
  if (props.columns.some((c) => sameColumn(c, col))) {
    error.value = t('deck.duplicate')
    return
  }
  emit('add', col)
  emit('update:modelValue', false)
  actor.value = ''
  query.value = ''
}
</script>

<style scoped>
.deck-add__title {
  white-space: normal;
}
</style>
