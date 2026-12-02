<template>
  <div class="space-data-delete">
    <v-btn
      variant="text"
      color="error"
      prepend-icon="mdi-delete-outline"
      class="space-data-delete__button"
      :loading="spaceCleanupBusy"
      :disabled="!did || spaceCleanupBusy"
      @click="open = true"
    >
      {{ $t(`spaceCleanup.${scope}.button`) }}
    </v-btn>
    <SpaceNotice v-if="unavailable" :error="lastError" />

    <!-- 縦に長いので、スマートフォンで下のナビゲーションに重ならない高さにする -->
    <v-dialog v-model="open" max-width="480" max-height="calc(100% - 144px)" scrollable :persistent="spaceCleanupBusy">
      <v-card :title="$t(`spaceCleanup.${scope}.title`)">
        <v-card-text tabindex="0">
          <p class="mb-2">{{ $t(`spaceCleanup.${scope}.text`) }}</p>
          <ul v-if="scope === 'all'" class="space-data-delete__list mb-2">
            <li v-for="key in ALL_ITEMS" :key="key">{{ $t(`spaceCleanup.all.items.${key}`) }}</li>
          </ul>
          <p class="mb-2">{{ $t(`spaceCleanup.${scope}.kept`) }}</p>
          <p class="mb-2">{{ $t(`spaceCleanup.${scope}.turnOff`) }}</p>
          <p class="text-medium-emphasis">{{ $t('spaceCleanup.otherDevices') }}</p>
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-spacer />
          <v-btn variant="text" :disabled="spaceCleanupBusy" @click="open = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" :loading="spaceCleanupBusy" :disabled="spaceCleanupBusy" @click="remove">
            {{ $t('spaceCleanup.confirm') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import { SpaceUnavailableError } from '@/lib/space'
import { deletePersonalSpaceData, spaceCleanupBusy } from '@/lib/spaceCleanup'
import type { SpaceCleanupScope } from '@/lib/spaceCleanup'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

/** 自分だけのスペースに保存したデータを消すボタンと確認のダイアログ (#232) */
const props = defineProps<{ scope: SpaceCleanupScope }>()

const ALL_ITEMS = ['settings', 'deviceData', 'bookmarks', 'joinedSpace'] as const

const { t } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()

const did = computed(() => accounts.activeDid)
const open = ref(false)
const lastError = ref<unknown>(null)
const unavailable = computed(() => lastError.value instanceof SpaceUnavailableError)

/** ダイアログを開いたときのアカウント (確かめたアカウントのデータだけを消す) */
let openedFor: string | null = null
watch(open, (value) => {
  if (value) openedFor = did.value
})
// アカウントを切り替えたら、ダイアログを閉じ、前のアカウントのエラーの表示を消す
watch(did, () => {
  open.value = false
  lastError.value = null
})

async function remove() {
  const d = did.value
  if (!d || spaceCleanupBusy.value || d !== openedFor) return
  lastError.value = null
  try {
    const result = await deletePersonalSpaceData(d, props.scope)
    open.value = false
    if (result.aborted) toast.error(t('spaceCleanup.aborted'))
    else if (result.failed) toast.error(t('spaceCleanup.partial', { n: result.failed }))
    else toast.success(t('spaceCleanup.deleted'))
  } catch (e) {
    open.value = false
    lastError.value = e
    // スペースが使えない理由は SpaceNotice で出す。それ以外は通知で出す
    if (!(e instanceof SpaceUnavailableError)) catchError(e)
  }
}
</script>

<style scoped>
.space-data-delete__button {
  /* スマートフォン幅で長い文言が切れないように折り返す */
  height: auto !important;
  min-height: 36px;
  white-space: normal;
  text-align: start;
}

.space-data-delete__button :deep(.v-btn__content) {
  white-space: normal;
}

.space-data-delete__list {
  padding-inline-start: 1.25rem;
}
</style>
