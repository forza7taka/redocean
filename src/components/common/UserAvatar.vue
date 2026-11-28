<template>
  <component :is="to ? 'router-link' : 'span'" :to="to" class="user-avatar" :aria-label="label">
    <v-avatar :size="size" :class="{ 'user-avatar--blur': blur }" color="surface-variant">
      <v-img v-if="profile?.avatar" :src="profile.avatar" alt="" cover />
      <v-icon v-else icon="mdi-account" />
    </v-avatar>
  </component>
</template>

<script setup>
import { computed } from 'vue'
import { profileModeration, uiOf } from '@/lib/moderation'
import { profileRoute } from '@/lib/uri'

const props = defineProps({
  profile: { type: Object, default: null },
  size: { type: [Number, String], default: 40 },
  link: { type: Boolean, default: true },
})

const blur = computed(() => uiOf(profileModeration(props.profile), 'avatar').blur)
const to = computed(() => (props.link && props.profile ? profileRoute(props.profile.handle || props.profile.did) : null))
const label = computed(() => (props.profile ? `@${props.profile.handle}` : undefined))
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
