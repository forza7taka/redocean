<template>
  <v-dialog :model-value="modelValue" max-width="480" :persistent="saving" @update:model-value="close">
    <v-card :title="$t('bookmarks.private.editTitle')">
      <v-card-text>
        <!-- 注意書き (SpaceNotice) は画面の上に出している。ダイアログでは使えない理由だけを出す -->
        <v-alert v-if="unavailable" type="error" variant="tonal" density="compact" class="mb-2" role="alert">
          {{ unavailable === 'unsupported' ? $t('space.unsupported') : $t('space.scopeMissing') }}
        </v-alert>
        <v-select
          v-model="folder"
          :items="folderOptions"
          :label="$t('bookmarks.private.folder')"
          :disabled="saving"
          variant="outlined"
          density="comfortable"
          class="mb-2"
        />
        <v-textarea
          v-model="note"
          :label="$t('bookmarks.private.noteLabel')"
          :counter="MAX_BOOKMARK_NOTE"
          :counter-value="bookmarkNoteLength"
          :rules="[noteRule]"
          :disabled="saving"
          variant="outlined"
          rows="3"
          auto-grow
        />
        <p class="text-body-small text-medium-emphasis">{{ $t('bookmarks.private.editHelp') }}</p>
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <v-spacer />
        <v-btn variant="text" :disabled="saving" @click="close(false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="saving" :disabled="tooLong" @click="save">{{ $t('common.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { MAX_BOOKMARK_NOTE, bookmarkNoteLength } from '@/lib/privateBookmarks'
import { SpaceUnavailableError } from '@/lib/space'
import type { BookmarkFolder, BookmarkInfo } from '@/lib/privateBookmarks'

/** 1 つのブックマークのフォルダとメモを編集する (#219)。保存は呼び出し元が行う */
const props = defineProps<{
  modelValue: boolean
  folders: BookmarkFolder[]
  /** 開いたときの値 */
  info: BookmarkInfo | null
  saving: boolean
  error: unknown
}>()
const emit = defineEmits<{ 'update:modelValue': [open: boolean]; save: [changes: { folder: string | null; note: string }] }>()

const { t } = useI18n()
const NONE = '__none__'
const folder = ref<string>(NONE)
const note = ref('')

// 開くたびに、その時点の値で始める
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    const current = props.info?.folder
    folder.value = current && props.folders.some((f) => f.rkey === current) ? current : NONE
    note.value = props.info?.note ?? ''
  },
  { immediate: true },
)

const folderOptions = computed(() => [
  { title: t('bookmarks.private.none'), value: NONE },
  ...props.folders.map((f) => ({ title: f.name, value: f.rkey })),
])
const unavailable = computed(() => (props.error instanceof SpaceUnavailableError ? props.error.reason : null))
// 保存するときと同じく、見た目の文字 (書記素) で数える (#226)
const tooLong = computed(() => bookmarkNoteLength(note.value) > MAX_BOOKMARK_NOTE)
const noteRule = () => !tooLong.value || t('common.tooLong')

function close(open: boolean) {
  if (!open && props.saving) return
  emit('update:modelValue', open)
}

function save() {
  if (props.saving || tooLong.value) return
  emit('save', { folder: folder.value === NONE ? null : folder.value, note: note.value })
}
</script>
