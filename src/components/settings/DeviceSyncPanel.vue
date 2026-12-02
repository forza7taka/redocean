<template>
  <div class="device-sync">
    <h3 class="text-body-large font-weight-bold mt-4 mb-1">{{ $t('deviceSync.title') }}</h3>
    <v-switch
      v-model="settings.features.spaceDeviceSync"
      :label="$t('settings.feature.spaceDeviceSync')"
      color="primary"
      inset
      hide-details
      :disabled="deviceSyncBusy || spaceCleanupBusy"
    />
    <template v-if="settings.features.spaceDeviceSync">
      <p class="text-body-small mb-1">{{ $t('deviceSync.help') }}</p>
      <p class="text-body-small mb-1">{{ $t('deviceSync.excluded') }}</p>
      <p class="text-body-small text-medium-emphasis mb-2">{{ $t('deviceSync.merge') }}</p>
      <SpaceNotice :error="deviceSyncError" />
      <v-alert v-if="tooLargeText" type="warning" variant="tonal" density="compact" class="mb-2" role="status">
        {{ $t('deviceSync.tooLarge', { list: tooLargeText }) }}
      </v-alert>
      <p class="text-body-small mb-2">
        {{ syncedAt ? $t('deviceSync.lastSynced', { time: formatDate(syncedAt, locale) }) : $t('deviceSync.neverSynced') }}
      </p>
      <v-btn variant="outlined" prepend-icon="mdi-sync" class="mb-3" :loading="deviceSyncBusy" :disabled="!did" @click="syncNow">
        {{ $t('deviceSync.syncNow') }}
      </v-btn>
    </template>
    <!-- 同期をオフにしたあとでも消せるように、スイッチの状態によらず出す (#232) -->
    <p class="text-body-small text-medium-emphasis mb-1">{{ $t('spaceCleanup.deviceData.help') }}</p>
    <SpaceDataDeleteButton scope="deviceData" class="mb-3" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import SpaceDataDeleteButton from '@/components/settings/SpaceDataDeleteButton.vue'
import { formatDate } from '@/lib/format'
import { deviceSyncBusy, deviceSyncError, deviceSyncTooLarge, syncActiveAccount } from '@/lib/deviceSync'
import { spaceCleanupBusy } from '@/lib/spaceCleanup'
import { useAccountsStore } from '@/stores/accounts'
import { useDeviceSyncStore } from '@/stores/deviceSync'
import { useSettingsStore } from '@/stores/settings'
import { useToast } from '@/common/toast'

/** 端末だけのデータをスペースで同期する (#218)。設定の同期の欄に置く */
const { t, locale } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const deviceSync = useDeviceSyncStore()
const toast = useToast()

const did = computed(() => accounts.activeDid)
const syncedAt = computed(() => (did.value ? (deviceSync.syncedAt[did.value] ?? null) : null))
const tooLargeText = computed(() => deviceSyncTooLarge.value.map((c) => t(`deviceSync.category.${c}`)).join(' / '))
async function syncNow() {
  await syncActiveAccount()
  // エラーは deviceSyncError に入り、注意書き (SpaceNotice) で理由を出す
  if (!deviceSyncError.value) toast.success(t('deviceSync.synced'))
}
</script>
