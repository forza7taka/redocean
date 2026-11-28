<template>
  <v-expansion-panels v-model="open" class="search-builder" flat>
    <v-expansion-panel value="advanced" :title="$t('feedsPlus.advanced')">
      <v-expansion-panel-text>
        <form @submit.prevent="apply">
          <p class="search-builder__help text-medium-emphasis">{{ $t('feedsPlus.advancedHelp') }}</p>
          <div class="search-builder__grid">
            <v-text-field v-model="fields.words" :label="$t('feedsPlus.words')" variant="outlined" density="comfortable" hide-details />
            <v-text-field v-model="fields.phrase" :label="$t('feedsPlus.phrase')" variant="outlined" density="comfortable" hide-details />
            <v-text-field v-model="fields.exclude" :label="$t('feedsPlus.exclude')" variant="outlined" density="comfortable" hide-details />
            <v-text-field
              v-model="fields.tags"
              :label="$t('feedsPlus.tags')"
              placeholder="#bluesky"
              variant="outlined"
              density="comfortable"
              hide-details
            />
            <v-text-field
              v-model="fields.from"
              :label="$t('feedsPlus.from')"
              :hint="$t('feedsPlus.fromHint')"
              placeholder="alice.bsky.social"
              :error-messages="errors.includes('from') ? $t('feedsPlus.invalid') : undefined"
              autocapitalize="off"
              spellcheck="false"
              variant="outlined"
              density="comfortable"
              persistent-hint
            />
            <v-text-field
              v-model="fields.mentions"
              :label="$t('feedsPlus.mentions')"
              :error-messages="errors.includes('mentions') ? $t('feedsPlus.invalid') : undefined"
              autocapitalize="off"
              spellcheck="false"
              variant="outlined"
              density="comfortable"
              :hide-details="!errors.includes('mentions')"
            />
            <v-select
              v-model="fields.lang"
              :items="langItems"
              :label="$t('feedsPlus.lang')"
              variant="outlined"
              density="comfortable"
              hide-details
            />
            <v-text-field
              v-model="fields.domain"
              :label="$t('feedsPlus.domain')"
              :error-messages="errors.includes('domain') ? $t('feedsPlus.invalid') : undefined"
              placeholder="example.com"
              autocapitalize="off"
              spellcheck="false"
              variant="outlined"
              density="comfortable"
              :hide-details="!errors.includes('domain')"
            />
            <v-text-field
              v-model="fields.since"
              type="date"
              :label="$t('feedsPlus.since')"
              :error-messages="errors.includes('since') ? $t('feedsPlus.invalid') : undefined"
              variant="outlined"
              density="comfortable"
              :hide-details="!errors.includes('since')"
            />
            <v-text-field
              v-model="fields.until"
              type="date"
              :label="$t('feedsPlus.until')"
              :error-messages="errors.includes('until') ? $t('feedsPlus.invalid') : undefined"
              variant="outlined"
              density="comfortable"
              :hide-details="!errors.includes('until')"
            />
          </div>
          <p class="search-builder__preview">
            <span class="text-medium-emphasis">{{ $t('feedsPlus.preview') }}:</span>
            <code>{{ query || '—' }}</code>
          </p>
          <div class="search-builder__actions">
            <v-btn variant="text" @click="clear">{{ $t('feedsPlus.clear') }}</v-btn>
            <v-btn type="submit" color="primary" variant="flat" :disabled="!query || errors.length > 0">{{ $t('feedsPlus.apply') }}</v-btn>
          </div>
        </form>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { LANGUAGE_OPTIONS } from '@/lib/languages'
import { buildSearchQuery, EMPTY_SEARCH_FIELDS, parseSearchQuery, searchFieldErrors } from '@/lib/searchQuery'

const props = defineProps<{
  /** 今の検索語 (入力欄の初期値にする) */
  initial: string
  /** 最初から開いておく */
  expanded?: boolean
}>()
const emit = defineEmits<{ search: [q: string] }>()
const { t } = useI18n()

const open = ref<string | undefined>(props.expanded ? 'advanced' : undefined)
const fields = reactive(parseSearchQuery(props.initial))
const errors = computed(() => searchFieldErrors(fields))
const query = computed(() => buildSearchQuery(fields))
const langItems = computed(() => [{ value: '', title: t('feedsPlus.langAny') }, ...LANGUAGE_OPTIONS])

function clear() {
  Object.assign(fields, EMPTY_SEARCH_FIELDS)
}

function apply() {
  if (query.value && !errors.value.length) emit('search', query.value)
}
</script>

<style scoped>
.search-builder {
  padding: 0 16px 8px;
}

.search-builder__help {
  margin: 0 0 12px;
  font-size: var(--font-size-14);
}

.search-builder__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  align-items: start;
  gap: 12px;
}

.search-builder__preview {
  margin: 12px 0 0;
  overflow-wrap: anywhere;
}

.search-builder__preview code {
  margin-left: 4px;
}

.search-builder__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
</style>
