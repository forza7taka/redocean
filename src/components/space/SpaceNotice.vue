<template>
  <div class="space-notice">
    <v-alert type="warning" variant="tonal" density="compact" :title="$t('space.noticeTitle')" class="mb-2">
      {{ $t('space.notice') }}
    </v-alert>
    <v-alert v-if="unavailable" type="error" variant="tonal" density="compact" class="mb-2" role="alert">
      {{ unavailable === 'unsupported' ? $t('space.unsupported') : $t('space.scopeMissing') }}
    </v-alert>
    <div v-if="consent === 'needsConsent' || unavailable === 'scope'" class="mb-2">
      <p class="text-body-small mb-1">{{ $t('space.consentNeeded') }}</p>
      <v-btn variant="outlined" prepend-icon="mdi-shield-key-outline" :loading="redirecting" @click="grant">
        {{ $t('space.consentButton') }}
      </v-btn>
    </div>
    <p v-else-if="consent === 'password'" class="text-body-small text-medium-emphasis mb-2">{{ $t('space.passwordNote') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { loginWithOAuth, spaceConsent } from '@/lib/agent'
import type { SpaceConsent } from '@/lib/agent'
import { SpaceUnavailableError } from '@/lib/space'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'

/**
 * スペースを使う機能 (#217〜#221) の注意書き。試験的で使えなくなることがある旨を必ず出す。
 * 権限に同意していなければ、同意し直すボタンを出す。
 */
const props = defineProps<{
  /** 直前の操作で起きたエラー (使えない理由が分かれば表示する) */
  error?: unknown
}>()

const route = useRoute()
const { locale } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()

const consent = ref<SpaceConsent | null>(null)
const redirecting = ref(false)
const unavailable = computed(() => (props.error instanceof SpaceUnavailableError ? props.error.reason : null))

watch(
  () => accounts.activeDid,
  async (did) => {
    consent.value = null
    if (!did) return
    try {
      const value = await spaceConsent(did)
      if (accounts.activeDid === did) consent.value = value
    } catch {
      // 確かめられなくても画面は使える (操作したときにエラーで分かる)
    }
  },
  { immediate: true },
)

async function grant() {
  const account = accounts.accounts.find((a) => a.did === accounts.activeDid)
  if (!account || redirecting.value) return
  redirecting.value = true
  try {
    // Bluesky の認可画面へ移動する (戻ってきたら、この画面を開き直す)。
    // ハンドルは変わったり他の人に移ったりするので、DID で始める (レビューの指摘)
    await loginWithOAuth(account.did, route.fullPath, locale.value, true)
  } catch (e) {
    catchError(e)
  } finally {
    redirecting.value = false
  }
}
</script>
