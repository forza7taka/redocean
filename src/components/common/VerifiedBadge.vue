<template>
  <span v-if="kind" class="verified-badge" :class="`verified-badge--${kind}`" role="img" :aria-label="label" :title="label">
    <v-icon :icon="kind === 'verifier' ? 'mdi-shield-check' : 'mdi-check-decagram'" :size="size" />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AppBskyActorDefs } from '@atproto/api'
import { useBskyStore } from '@/stores/bsky'

const props = withDefaults(defineProps<{ verification?: AppBskyActorDefs.VerificationState; size?: number | string }>(), {
  verification: undefined,
  size: 16,
})
const { t } = useI18n()
const bsky = useBskyStore()

// 認証済みアカウント (verified) と、他者を認証できる信頼された認証者 (verifier) を区別する
const kind = computed(() => {
  // ユーザーがバッジを非表示に設定している場合は出さない (app.bsky.actor.defs#verificationPrefs)
  if (bsky.prefs?.verificationPrefs?.hideBadges) return null
  if (props.verification?.trustedVerifierStatus === 'valid') return 'verifier'
  if (props.verification?.verifiedStatus === 'valid') return 'verified'
  return null
})
const label = computed(() => (kind.value === 'verifier' ? t('profile.trustedVerifier') : t('profile.verified')))
</script>

<style scoped>
.verified-badge {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  margin-left: 4px;
  color: var(--color-primitive-blue-700);
}

.verified-badge--verifier {
  color: var(--color-primitive-blue-1000);
}
</style>
