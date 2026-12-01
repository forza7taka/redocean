<template>
  <!-- 投稿するアカウントを選ぶ (#106)。表示中のアカウントは切り替えない -->
  <div class="account-picker">
    <span :id="labelId" class="account-picker__label text-body-small">{{ $t('multiAccount.compose.label') }}</span>
    <v-menu location="bottom start">
      <template #activator="{ props: menuProps }">
        <v-btn
          v-bind="menuProps"
          variant="outlined"
          size="small"
          class="account-picker__btn"
          append-icon="mdi-chevron-down"
          :disabled="disabled"
          :aria-label="$t('multiAccount.compose.button', { handle: current?.handle ?? '?' })"
        >
          <v-avatar size="20" color="surface-variant" class="mr-1" :style="ring(modelValue)">
            <v-img v-if="current?.avatar" :src="current.avatar" alt="" cover />
            <v-icon v-else icon="mdi-account" size="16" />
          </v-avatar>
          <span class="account-picker__handle">{{ current ? `@${current.handle}` : '?' }}</span>
        </v-btn>
      </template>
      <v-list density="compact" min-width="240" :aria-labelledby="labelId">
        <v-list-item
          v-for="a in choices"
          :key="a.did"
          :active="a.did === modelValue"
          :title="a.displayName || a.handle"
          :subtitle="`@${a.handle}`"
          @click="emit('update:modelValue', a.did)"
        >
          <template #prepend>
            <v-avatar size="28" color="surface-variant" :style="ring(a.did)">
              <v-img v-if="a.avatar" :src="a.avatar" alt="" cover />
              <v-icon v-else icon="mdi-account" />
            </v-avatar>
          </template>
        </v-list-item>
      </v-list>
    </v-menu>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { signedInAccounts } from '@/lib/multiAccount'

const props = defineProps<{ modelValue: string | null; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [did: string] }>()

const accounts = useAccountsStore()
const settings = useSettingsStore()
const labelId = useId()

const choices = computed(() => signedInAccounts(accounts.accounts))
const current = computed(() => accounts.accounts.find((a) => a.did === props.modelValue) ?? null)

function ring(did: string | null) {
  const color = settings.prefsFor(did).color
  return color ? { outline: `2px solid ${color}`, outlineOffset: '1px' } : null
}
</script>

<style scoped>
.account-picker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-bottom: 8px;
  min-width: 0;
}

.account-picker__label {
  color: var(--dads-text-sub);
}

.account-picker__btn {
  max-width: 100%;
  text-transform: none;
}

.account-picker__btn :deep(.v-btn__content) {
  min-width: 0;
}

.account-picker__handle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
