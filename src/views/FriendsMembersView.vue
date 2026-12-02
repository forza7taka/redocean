<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('spaces.friends.membersTitle')" />

    <SpaceFeatureOff v-if="!settings.features.closeFriends" feature="closeFriends" />

    <div v-else-if="accounts.activeDid" class="pa-4">
      <SpaceNotice :error="error" />
      <p v-if="preparing" class="text-medium-emphasis">{{ $t('common.loading') }}</p>
      <v-alert v-else-if="!ready" type="error" variant="tonal" density="compact">
        {{ $t('common.loadFailed') }}
        <template #append>
          <v-btn size="small" variant="text" @click="prepare">{{ $t('common.retry') }}</v-btn>
        </template>
      </v-alert>
      <SpaceMembers
        v-else
        :space-ref="circleRefOf(accounts.activeDid).ref"
        :write="false"
        :title="$t('spaces.friends.members')"
        :help="$t('spaces.friends.membersHelp')"
        :dm-message="(url: string) => $t('spaces.members.dmTextCircle', { url })"
        @error="error = $event"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import PageHeader from '@/components/common/PageHeader.vue'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import SpaceFeatureOff from '@/components/space/SpaceFeatureOff.vue'
import SpaceMembers from '@/components/space/SpaceMembers.vue'
import { useAgent } from '@/lib/agent'
import { circleRefOf, ensureOwnCircle } from '@/lib/circle'
import { createLoadGuard } from '@/lib/spaceContent'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'

/** 親しい友だちのメンバー (#220)。スペースがなければ作ってからメンバー表を出す */
const accounts = useAccountsStore()
const settings = useSettingsStore()
const error = ref<unknown>(null)
const ready = ref(false)
const preparing = ref(false)
const guard = createLoadGuard()

async function prepare() {
  const did = accounts.activeDid
  const token = guard.begin(did)
  ready.value = false
  preparing.value = false
  if (!did || !settings.features.closeFriends) return
  preparing.value = true
  try {
    await ensureOwnCircle(useAgent(), did)
    if (!guard.isCurrent(token, accounts.activeDid)) return
    ready.value = true
    error.value = null
  } catch (e) {
    if (guard.isCurrent(token, accounts.activeDid)) error.value = e
  } finally {
    if (guard.isCurrent(token, accounts.activeDid)) preparing.value = false
  }
}

watch(() => [accounts.activeDid, settings.features.closeFriends], prepare, { immediate: true })
</script>
