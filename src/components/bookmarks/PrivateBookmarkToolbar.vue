<template>
  <section class="pb-toolbar" :aria-label="$t('bookmarks.private.title')">
    <SpaceNotice :error="state.error" />
    <p class="text-body-small text-medium-emphasis mb-2">{{ $t('bookmarks.private.help') }}</p>
    <v-alert v-if="loadFailed" type="warning" variant="tonal" density="compact" class="mb-2" role="status">
      {{ $t('bookmarks.private.loadFailed') }}
      <template #append>
        <v-btn variant="text" size="small" :loading="state.loading" @click="$emit('retry')">{{ $t('common.retry') }}</v-btn>
      </template>
    </v-alert>
    <div class="pb-toolbar__row">
      <v-select
        :model-value="modelValue"
        :items="options"
        :label="$t('bookmarks.private.filterLabel')"
        :disabled="!state.loaded"
        density="compact"
        variant="outlined"
        hide-details
        class="pb-toolbar__select"
        prepend-inner-icon="mdi-folder-outline"
        @update:model-value="$emit('update:modelValue', $event)"
      />
      <v-btn
        icon="mdi-folder-cog-outline"
        variant="text"
        :disabled="!state.loaded"
        :aria-label="$t('bookmarks.private.manage')"
        :title="$t('bookmarks.private.manage')"
        @click="$emit('manage')"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import { SpaceUnavailableError } from '@/lib/space'
import type { FolderFilter, PrivateBookmarkState } from '@/lib/privateBookmarks'

/** ブックマークの画面の上に出す、フォルダの絞り込みと管理の入口 (#219) */
const props = defineProps<{
  state: PrivateBookmarkState
  modelValue: FolderFilter
}>()
defineEmits<{ 'update:modelValue': [value: FolderFilter]; manage: []; retry: [] }>()

const { t } = useI18n()
// 使えない理由が分かるときは注意書き (SpaceNotice) に出るので、ここでは分からないエラーだけを出す
const loadFailed = computed(
  () => !props.state.loaded && !props.state.loading && props.state.error !== null && !(props.state.error instanceof SpaceUnavailableError),
)
const options = computed(() => [
  { title: t('bookmarks.private.all'), value: 'all' },
  { title: t('bookmarks.private.none'), value: 'none' },
  ...props.state.folders.map((f) => ({ title: f.name, value: f.rkey })),
])
</script>

<style scoped>
.pb-toolbar {
  padding: 8px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.pb-toolbar__row {
  display: flex;
  gap: 4px;
  align-items: center;
}

.pb-toolbar__select {
  flex: 1;
  min-width: 0;
}
</style>
