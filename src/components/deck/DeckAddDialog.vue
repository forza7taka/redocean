<template>
  <v-dialog :model-value="modelValue" max-width="480" @update:model-value="$emit('update:modelValue', $event)">
    <v-card>
      <v-card-title class="deck-add__title">{{ $t('deck.addTitle') }}</v-card-title>
      <v-form @submit.prevent="submit">
        <v-card-text>
          <v-radio-group v-model="type" :label="$t('deck.type')" hide-details class="mb-4">
            <v-radio v-for="ty in TYPES" :key="ty" :value="ty" :label="$t(`deck.types.${ty}`)" />
          </v-radio-group>
          <template v-if="type === 'feed'">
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
            v-else-if="type === 'author'"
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
          <p v-if="error && (type === 'timeline' || type === 'notifications')" class="text-error" role="alert">{{ error }}</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
          <v-btn type="submit" color="primary" variant="flat" :disabled="type === 'feed' && !feedOptions.length">{{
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
import { DECK_MAX_QUERY, newColumnId, normalizeActor, normalizeQuery, sameColumn } from '@/lib/deck'
import type { DeckColumn, DeckColumnType, DeckSearchSort } from '@/lib/deck'
import { feedName, loadFeedNames } from '@/lib/feedNames'
import { useBskyStore } from '@/stores/bsky'

const props = defineProps<{ modelValue: boolean; columns: readonly DeckColumn[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; add: [column: DeckColumn] }>()
const { t } = useI18n()
const bsky = useBskyStore()

// 'list' は保存したフィードの選択肢に含める
const TYPES: DeckColumnType[] = ['timeline', 'notifications', 'feed', 'author', 'search']
const type = ref<DeckColumnType>('timeline')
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
    loadFeedNames(savedFeeds.value).catch(() => undefined)
  },
)
watch([type, feed, actor, query], () => (error.value = ''))

function build(): DeckColumn | null {
  const base = { id: newColumnId(), width: 'medium' as const }
  switch (type.value) {
    case 'timeline':
    case 'notifications':
      return { ...base, type: type.value }
    case 'feed': {
      const [kind, uri] = (feed.value ?? '').split('|')
      if (!uri) {
        error.value = t('common.required')
        return null
      }
      return { ...base, type: kind === 'list' ? 'list' : 'feed', uri }
    }
    case 'author': {
      const value = normalizeActor(actor.value)
      if (!value) {
        error.value = t('deck.actorInvalid')
        return null
      }
      return { ...base, type: 'author', actor: value }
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
