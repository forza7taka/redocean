<template>
  <div v-if="!ui.filter" class="actor-item">
    <UserAvatar :profile="actor" :size="44" />
    <router-link :to="profileRoute(actor.handle)" class="actor-item__body">
      <span class="font-weight-bold text-truncate d-block"
        >{{ actor.displayName || actor.handle }}<VerifiedBadge :verification="actor.verification" :size="14"
      /></span>
      <span class="text-medium-emphasis text-truncate d-block">@{{ actor.handle }}</span>
      <span v-if="description" class="actor-item__desc">{{ description }}</span>
    </router-link>
    <v-btn
      v-if="actor.did !== accounts.activeDid && !actor.viewer?.blocking && !actor.viewer?.blockedBy"
      size="small"
      :variant="actor.viewer?.following ? 'outlined' : 'flat'"
      color="primary"
      @click="run"
    >
      {{ actor.viewer?.following ? $t('profile.unfollow') : $t('profile.follow') }}
    </v-btn>
    <slot name="append" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import UserAvatar from './UserAvatar.vue'
import VerifiedBadge from './VerifiedBadge.vue'
import { profileRoute } from '@/lib/uri'
import { toggleFollow } from '@/lib/actions'
import { profileModeration, uiOf } from '@/lib/moderation'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import type { AnyProfileView } from '@/types'

const props = defineProps<{ actor: AnyProfileView }>()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const description = computed(() => ('description' in props.actor ? props.actor.description : undefined))
const ui = computed(() => uiOf(profileModeration(props.actor), 'profileList'))

async function run() {
  try {
    await toggleFollow(props.actor)
  } catch (e) {
    catchError(e)
  }
}
</script>

<style scoped>
.actor-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.actor-item__body {
  flex: 1;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.actor-item__body:hover .font-weight-bold {
  text-decoration: underline;
}

.actor-item__desc {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 0.875rem;
  margin-top: 2px;
}
</style>
