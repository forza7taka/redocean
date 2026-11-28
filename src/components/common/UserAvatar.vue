<template>
  <component :is="to ? 'router-link' : 'span'" :to="to" class="user-avatar" :aria-label="label">
    <v-avatar :size="size" :class="{ 'user-avatar--blur': blur }" color="surface-variant">
      <v-img v-if="profile?.avatar" :src="profile.avatar" alt="" cover />
      <v-icon v-else icon="mdi-account" />
    </v-avatar>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { profileModeration, uiOf } from '@/lib/moderation'
import { profileRoute } from '@/lib/uri'
import type { Account, AnyProfileView, ChatProfileView } from '@/types'

const props = withDefaults(
  defineProps<{ profile?: AnyProfileView | ChatProfileView | Account | null; size?: number | string; link?: boolean }>(),
  {
    profile: null,
    size: 40,
    link: true,
  },
)

// ログイン中アカウント (Account) はモデレーション対象外
// 端末に保存したアカウント (Account: service を持つ) はモデレーション対象外
const isAccount = (p: AnyProfileView | ChatProfileView | Account): p is Account => 'service' in p
const blur = computed(() => {
  const p = props.profile
  if (!p || isAccount(p)) return false
  return uiOf(profileModeration(p), 'avatar').blur
})
const to = computed(() => (props.link && props.profile ? profileRoute(props.profile.handle || props.profile.did) : null))
const handle = computed(() => props.profile?.handle)
const label = computed(() => (to.value && handle.value ? `@${handle.value}` : undefined))
</script>

<style scoped>
.user-avatar {
  display: inline-flex;
  flex-shrink: 0;
  border-radius: 50%;
}

.user-avatar--blur :deep(img) {
  filter: blur(8px);
}
</style>
