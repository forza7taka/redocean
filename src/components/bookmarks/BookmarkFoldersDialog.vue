<template>
  <v-dialog :model-value="modelValue" max-width="520" :persistent="busy" scrollable @update:model-value="close">
    <v-card :title="$t('bookmarks.private.foldersTitle')">
      <v-card-text>
        <!-- 注意書き (SpaceNotice) は画面の上に出している。ダイアログでは使えない理由だけを出す -->
        <v-alert v-if="unavailable" type="error" variant="tonal" density="compact" class="mb-2" role="alert">
          {{ unavailable === 'unsupported' ? $t('space.unsupported') : $t('space.scopeMissing') }}
        </v-alert>
        <form class="pb-folders__add" @submit.prevent="create">
          <v-text-field
            v-model="newName"
            :label="$t('bookmarks.private.newFolder')"
            :counter="MAX_FOLDER_NAME"
            :counter-value="folderNameLength"
            :rules="[nameRule]"
            :disabled="busy || full"
            :hint="full ? $t('bookmarks.private.tooMany', { n: MAX_FOLDERS }) : undefined"
            :persistent-hint="full"
            variant="outlined"
            density="compact"
            class="pb-folders__field"
          />
          <v-btn
            type="submit"
            color="primary"
            variant="flat"
            :loading="busyKey === 'create'"
            :disabled="busy || full || !validName(newName)"
          >
            {{ $t('bookmarks.private.create') }}
          </v-btn>
        </form>

        <p v-if="!state.folders.length" class="text-body-small text-medium-emphasis mt-2">{{ $t('bookmarks.private.noFolders') }}</p>
        <ul v-else class="pb-folders__list" :aria-label="$t('bookmarks.private.foldersTitle')">
          <li v-for="f in state.folders" :key="f.rkey" class="pb-folders__item">
            <form v-if="editing === f.rkey" class="pb-folders__rename" @submit.prevent="rename(f)">
              <v-text-field
                v-model="editName"
                :label="$t('bookmarks.private.renameField')"
                :counter="MAX_FOLDER_NAME"
                :counter-value="folderNameLength"
                :rules="[nameRule]"
                :disabled="busy"
                variant="outlined"
                density="compact"
                class="pb-folders__field"
                autofocus
              />
              <div class="pb-folders__buttons">
                <v-btn variant="text" :disabled="busy" @click="editing = null">{{ $t('common.cancel') }}</v-btn>
                <v-btn type="submit" color="primary" variant="flat" :loading="busyKey === f.rkey" :disabled="busy || !validName(editName)">
                  {{ $t('common.save') }}
                </v-btn>
              </div>
            </form>
            <div v-else-if="confirming === f.rkey" class="pb-folders__confirm" role="group" :aria-label="f.name">
              <p class="text-body-small mb-1">{{ $t('bookmarks.private.deleteConfirm', { name: f.name }) }}</p>
              <div class="pb-folders__buttons">
                <v-btn variant="text" :disabled="busy" @click="confirming = null">{{ $t('common.cancel') }}</v-btn>
                <v-btn color="error" variant="flat" :loading="busyKey === f.rkey" :disabled="busy" @click="remove(f)">
                  {{ $t('bookmarks.private.deleteYes') }}
                </v-btn>
              </div>
            </div>
            <template v-else>
              <span class="pb-folders__name">
                <v-icon icon="mdi-folder-outline" aria-hidden="true" />
                <span class="pb-folders__name-text">{{ f.name }}</span>
              </span>
              <v-btn
                icon="mdi-pencil-outline"
                variant="text"
                :disabled="busy"
                :aria-label="$t('bookmarks.private.rename', { name: f.name })"
                @click="startRename(f)"
              />
              <v-btn
                icon="mdi-delete-outline"
                variant="text"
                :disabled="busy"
                :aria-label="$t('bookmarks.private.delete', { name: f.name })"
                @click="startDelete(f)"
              />
            </template>
          </li>
        </ul>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" :disabled="busy" @click="close(false)">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAgent } from '@/lib/agent'
import {
  FolderLimitError,
  MAX_FOLDERS,
  MAX_FOLDER_NAME,
  createFolder,
  deleteFolder,
  folderNameLength,
  normalizeFolderName,
  renameFolder,
} from '@/lib/privateBookmarks'
import type { BookmarkFolder, PrivateBookmarkState } from '@/lib/privateBookmarks'
import { SpaceUnavailableError } from '@/lib/space'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

/** 非公開のブックマークのフォルダの作成・名前の変更・削除 (#219) */
const props = defineProps<{ modelValue: boolean; state: PrivateBookmarkState }>()
const emit = defineEmits<{ 'update:modelValue': [open: boolean] }>()

const { t } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()

const newName = ref('')
const editing = ref<string | null>(null)
const editName = ref('')
const confirming = ref<string | null>(null)
/** 処理中の操作 ('create' かフォルダの rkey)。処理中は他の操作をさせない (二重押しを防ぐ) */
const busyKey = ref<string | null>(null)
const busy = computed(() => busyKey.value !== null)
const unavailable = computed(() => (props.state.error instanceof SpaceUnavailableError ? props.state.error.reason : null))
const full = computed(() => props.state.folders.length >= MAX_FOLDERS)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    newName.value = ''
    editing.value = null
    confirming.value = null
  },
)

// 保存するときと同じく、見た目の文字 (書記素) で数える (#226)
const tooLong = (name: string) => folderNameLength(name) > MAX_FOLDER_NAME
const validName = (name: string) => normalizeFolderName(name).length > 0 && !tooLong(name)
const nameRule = (v: string) => !tooLong(v ?? '') || t('common.tooLong')

function close(open: boolean) {
  if (!open && busy.value) return
  emit('update:modelValue', open)
}

/** 操作を始めた時点のアカウントで行う (途中でアカウントを切り替えても、別のアカウントに書かない) */
async function run(key: string, fn: (did: string) => Promise<void>) {
  const did = accounts.activeDid
  if (!did || busy.value) return
  busyKey.value = key
  try {
    await fn(did)
  } catch (e) {
    if (e instanceof FolderLimitError) toast.error(t('bookmarks.private.tooMany', { n: MAX_FOLDERS }))
    // 使えない理由は注意書き (SpaceNotice) に出す
    else if (!(e instanceof SpaceUnavailableError)) catchError(e)
  } finally {
    busyKey.value = null
  }
}

function create() {
  if (!validName(newName.value)) return
  const name = newName.value
  run('create', async (did) => {
    await createFolder(useAgent(), did, name)
    newName.value = ''
  })
}

function startRename(f: BookmarkFolder) {
  confirming.value = null
  editing.value = f.rkey
  editName.value = f.name
}

function rename(f: BookmarkFolder) {
  if (!validName(editName.value)) return
  const name = editName.value
  run(f.rkey, async (did) => {
    await renameFolder(useAgent(), did, f.rkey, name)
    editing.value = null
  })
}

function startDelete(f: BookmarkFolder) {
  editing.value = null
  confirming.value = f.rkey
}

function remove(f: BookmarkFolder) {
  run(f.rkey, async (did) => {
    const { failed } = await deleteFolder(useAgent(), did, f.rkey)
    confirming.value = null
    if (failed) toast.error(t('bookmarks.private.deletePartly', { n: failed }))
    else toast.success(t('bookmarks.private.deleted'))
  })
}
</script>

<style scoped>
.pb-folders__add,
.pb-folders__rename {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: flex-start;
}

.pb-folders__field {
  flex: 1 1 180px;
  min-width: 0;
}

.pb-folders__add .v-btn {
  margin-top: 4px;
}

.pb-folders__list {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.pb-folders__item {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  padding: 4px 0;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.pb-folders__item > form,
.pb-folders__confirm {
  flex: 1 1 100%;
}

.pb-folders__name {
  display: flex;
  flex: 1;
  gap: 6px;
  align-items: center;
  min-width: 0;
}

.pb-folders__name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pb-folders__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: flex-end;
  width: 100%;
}
</style>
