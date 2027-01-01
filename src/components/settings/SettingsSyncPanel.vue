<template>
  <div>
    <v-switch
      :model-value="enabled"
      :label="$t('settingsSync.enable')"
      color="primary"
      inset
      hide-details
      :loading="busy"
      :disabled="busy || !did"
      @update:model-value="onToggle"
    />
    <p class="text-body-small text-medium-emphasis mb-2">{{ $t('settingsSync.help') }}</p>
    <v-switch
      v-model="settings.features.spaceSync"
      :label="$t('settings.feature.spaceSync')"
      color="primary"
      inset
      hide-details
      :disabled="busy"
    />
    <template v-if="settings.features.spaceSync">
      <p class="text-body-small mb-2">{{ $t('settingsSync.spaceHelp') }}</p>
      <SpaceNotice :error="shownError" />
      <!-- スペースの設定を読めなかった (形式が正しくない・通信の失敗など)。公開の設定は取り込んでいる (#226) -->
      <v-alert v-if="readProblem" type="warning" variant="tonal" density="compact" class="mb-2" role="status">
        {{ readProblem === 'unreadable' ? $t('settingsSync.spaceUnreadable') : $t('settingsSync.spaceReadFailed') }}
      </v-alert>
    </template>
    <!-- スペースにも保存する設定のときも、公開の設定に保存し続ける (#217) -->
    <v-alert type="info" variant="tonal" density="compact" class="mb-3">{{ $t('settingsSync.publicNotice') }}</v-alert>

    <template v-if="enabled">
      <p class="text-body-small mb-2">
        {{ syncedAt ? $t('settingsSync.lastSynced', { time: formatDate(syncedAt, locale) }) : $t('settingsSync.neverSynced') }}
      </p>
      <div class="d-flex flex-wrap ga-2 mb-4">
        <v-btn variant="outlined" prepend-icon="mdi-cloud-upload-outline" :loading="busy" @click="run(save, 'settingsSync.saved')">
          {{ $t('settingsSync.saveNow') }}
        </v-btn>
        <v-btn variant="outlined" prepend-icon="mdi-cloud-download-outline" :loading="busy" @click="run(load, 'settingsSync.loaded')">
          {{ $t('settingsSync.loadNow') }}
        </v-btn>
      </div>
    </template>
    <v-btn
      v-else-if="hasRemote"
      variant="text"
      color="error"
      prepend-icon="mdi-delete-outline"
      class="mb-3"
      :loading="busy"
      @click="removeRemote"
    >
      {{ $t('settingsSync.deleteRemote') }}
    </v-btn>

    <h3 class="text-body-large font-weight-bold mt-2 mb-1">{{ $t('settingsSync.fileTitle') }}</h3>
    <p class="text-body-small text-medium-emphasis mb-2">{{ $t('settingsSync.fileHelp') }}</p>
    <div class="d-flex flex-wrap ga-2">
      <v-btn variant="outlined" prepend-icon="mdi-file-export-outline" :disabled="!did" @click="exportFile">{{
        $t('settingsSync.export')
      }}</v-btn>
      <v-btn variant="outlined" prepend-icon="mdi-file-import-outline" :disabled="!did" @click="fileInput?.click()">{{
        $t('settingsSync.import')
      }}</v-btn>
      <input
        ref="fileInput"
        type="file"
        accept="application/json,.json"
        class="d-none"
        :aria-label="$t('settingsSync.import')"
        @change="onFile"
      />
    </div>

    <v-dialog v-model="conflictOpen" max-width="440">
      <v-card :title="$t('settingsSync.conflictTitle')" :text="$t('settingsSync.conflictText')">
        <v-card-actions class="flex-wrap">
          <v-spacer />
          <v-btn variant="text" @click="conflictOpen = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn variant="outlined" @click="resolve('local')">{{ $t('settingsSync.useLocal') }}</v-btn>
          <v-btn color="primary" variant="flat" @click="resolve('remote')">{{ $t('settingsSync.useRemote') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import { formatDate } from '@/lib/format'
import { hasAgent } from '@/lib/agent'
import {
  SpaceSettingsReadError,
  SpaceSettingsUnreadableError,
  autoSyncError,
  deleteRemote,
  exportSettingsFile,
  fetchRemote,
  importSettingsFile,
  pullRemote,
  pushRemote,
} from '@/lib/settingsSync'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

const { t, locale } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const toast = useToast()

const did = computed(() => accounts.activeDid)
const enabled = computed(() => Boolean(did.value && settings.sync[did.value]?.enabled))
const syncedAt = computed(() => (did.value ? settings.sync[did.value]?.syncedAt : null))
const busy = ref(false)
const hasRemote = ref(false)
const conflictOpen = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
/** 直前の操作のエラー (スペースが使えない理由の表示に使う。#217) */
const lastError = ref<unknown>(null)
/** 直前の手動の操作で、スペースを読めなかった理由 (公開の設定は取り込めたとき。#226) */
const lastSpaceError = ref<unknown>(null)
/** この画面で手動の操作をしたか (したら、自動の同期のエラーではなく、その操作の結果を出す) */
const manualDone = ref(false)
const shownError = computed(() => lastError.value ?? (manualDone.value ? lastSpaceError.value : autoSyncError.value))
/** SpaceNotice が出さない、スペースを読めなかった理由 */
const readProblem = computed<'unreadable' | 'failed' | null>(() => {
  const e = shownError.value
  if (e instanceof SpaceSettingsUnreadableError) return 'unreadable'
  if (e instanceof SpaceSettingsReadError) return 'failed'
  return null
})

async function run(fn: () => Promise<unknown>, messageKey?: string) {
  busy.value = true
  lastError.value = null
  lastSpaceError.value = null
  manualDone.value = true
  try {
    await fn()
    if (messageKey) toast.success(t(messageKey))
  } catch (e) {
    lastError.value = e
    catchError(e)
  } finally {
    busy.value = false
  }
}

const save = () => pushRemote(did.value!)
const load = async () => {
  const { spaceError } = await pullRemote(did.value!)
  lastSpaceError.value = spaceError
}

/** 同期をオンにするとき、サーバに設定があればどちらを使うか選ぶ */
function onToggle(value: boolean | null) {
  const d = did.value
  if (!d) return
  if (!value) {
    settings.sync[d] = { enabled: false, syncedAt: settings.sync[d]?.syncedAt ?? null }
    return
  }
  run(async () => {
    const { value: remote, spaceError } = await fetchRemote(d)
    lastSpaceError.value = spaceError
    if (remote) conflictOpen.value = true
    else {
      await pushRemote(d)
      hasRemote.value = true
      toast.success(t('settingsSync.saved'))
    }
  })
}

function resolve(which: 'local' | 'remote') {
  conflictOpen.value = false
  run(() => (which === 'remote' ? load() : save()), which === 'remote' ? 'settingsSync.loaded' : 'settingsSync.saved')
}

function removeRemote() {
  run(async () => {
    await deleteRemote(did.value!)
    hasRemote.value = false
  }, 'settingsSync.deleted')
}

function exportFile() {
  if (!did.value) return
  exportSettingsFile(did.value).catch((e) => {
    console.warn('Failed to export settings', e)
    toast.error(t('settingsSync.exportFailed'))
  })
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !did.value) return
  if (await importSettingsFile(did.value, file)) toast.success(t('settingsSync.imported'))
  else toast.error(t('settingsSync.importFailed'))
}

onMounted(async () => {
  if (!did.value || !hasAgent()) return
  try {
    hasRemote.value = Boolean((await fetchRemote(did.value)).value)
  } catch {
    // 確認できなくても設定画面は使える
  }
})
</script>
