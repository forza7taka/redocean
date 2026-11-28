<template>
  <v-menu location="bottom end">
    <template #activator="{ props: menuProps }">
      <v-btn v-bind="menuProps" icon variant="text" :aria-label="$t('nav.accounts')">
        <v-avatar size="32" color="surface-variant" :style="ring(accounts.activeDid)">
          <v-img v-if="accounts.active?.avatar" :src="accounts.active.avatar" alt="" cover />
          <v-icon v-else icon="mdi-account" />
        </v-avatar>
      </v-btn>
    </template>
    <v-list density="compact" min-width="260">
      <v-list-subheader>{{ $t('nav.accounts') }}</v-list-subheader>
      <v-list-item
        v-for="a in accounts.accounts"
        :key="a.did"
        :active="a.did === accounts.activeDid"
        :title="a.displayName || a.handle"
        :subtitle="`@${a.handle}`"
        @click="choose(a)"
      >
        <template #prepend>
          <v-avatar size="32" color="surface-variant" :style="ring(a.did)">
            <v-img v-if="a.avatar" :src="a.avatar" alt="" cover />
            <v-icon v-else icon="mdi-account" />
          </v-avatar>
        </template>
        <template v-if="!a.session" #append>
          <v-chip size="x-small">{{ $t('login.signedOut') }}</v-chip>
        </template>
      </v-list-item>
      <v-divider />
      <v-list-item prepend-icon="mdi-account-plus-outline" :title="$t('login.addAccount')" :to="{ name: 'login' }" />
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { switchAccount } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import type { Account } from '@/types'

const router = useRouter()
const accounts = useAccountsStore()
const bsky = useBskyStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()

function ring(did: string | null) {
  const color = settings.prefsFor(did).color
  return color ? { outline: `2px solid ${color}`, outlineOffset: '2px' } : null
}

async function choose(account: Account) {
  if (!account.session) {
    router.push({ name: 'login' })
    return
  }
  if (account.did === accounts.activeDid) return
  try {
    await switchAccount(account.did)
    bsky.reset()
    await bsky.loadPreferences()
    router.push({ name: 'home' })
  } catch (e) {
    catchError(e)
  }
}
</script>
