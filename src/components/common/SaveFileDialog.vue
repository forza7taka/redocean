<template>
  <!-- iOS アプリ版だけ: 取得の終わったファイルを、もう一度押して保存する (共有シートを開く) -->
  <v-dialog :model-value="!!pendingSave" max-width="400" persistent>
    <v-card :title="$t('composePlus.downloadVideo')" :text="$t('composePlus.downloadVideoReady')">
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="pendingSave = null">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" @click="save">{{ $t('common.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useToast } from '@/common/toast'
import { pendingSave, saveFile } from '@/lib/saveFile'

const { t } = useI18n()
const toast = useToast()

async function save() {
  const file = pendingSave.value
  if (!file) return
  try {
    // 共有シートを閉じただけのときや失敗したときは、取得し直さずにもう一度押せるよう残す
    if ((await saveFile(file.blob, file.name)) && pendingSave.value === file) pendingSave.value = null
  } catch {
    toast.error(t('composePlus.downloadVideoFailed'))
  }
}
</script>
