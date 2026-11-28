<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('moderationPlus.manageTitle')" />

    <section v-if="settings.features.softMute" class="settings-section">
      <h2 class="section-title">{{ $t('moderationPlus.softTitle') }}</h2>
      <p class="text-body-medium">{{ $t('moderationPlus.softHelp') }}</p>
      <p v-if="softMutes.length === 0" class="text-medium-emphasis mb-0">{{ $t('moderationPlus.softNone') }}</p>
      <ul v-else class="mute-list">
        <li v-for="e in softMutes" :key="e.did" class="mute-list__item">
          <UserAvatar :profile="e" :size="36" :link="false" />
          <router-link :to="profileRoute(e.handle || e.did)" class="mute-list__name">
            <span class="d-block text-truncate font-weight-bold">{{ e.displayName || e.handle }}</span>
            <span class="d-block text-truncate text-medium-emphasis">@{{ e.handle }}</span>
          </router-link>
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            :aria-label="$t('moderationPlus.removeSoft', { name: e.handle })"
            @click="removeSoft(e)"
          />
        </li>
      </ul>
    </section>

    <section v-if="settings.features.timedMute" class="settings-section">
      <h2 class="section-title">{{ $t('moderationPlus.timedTitle') }}</h2>
      <p class="text-body-medium">{{ $t('moderationPlus.timedMuteNote') }}</p>
      <p v-if="timed.length === 0" class="text-medium-emphasis mb-0">{{ $t('moderationPlus.timedNone') }}</p>
      <ul v-else class="mute-list">
        <li v-for="e in timed" :key="e.did" class="mute-list__item">
          <router-link :to="profileRoute(e.handle || e.did)" class="mute-list__name">
            <span class="d-block text-truncate font-weight-bold">@{{ e.handle }}</span>
            <span class="d-block text-medium-emphasis text-body-small">{{
              $t('moderationPlus.mutedUntil', { time: new Date(e.until).toLocaleString(locale) })
            }}</span>
          </router-link>
          <v-btn
            icon="mdi-volume-high"
            size="small"
            variant="text"
            :loading="unmuting === e.did"
            :aria-label="$t('moderationPlus.unmuteNow', { name: e.handle })"
            @click="unmuteNow(e)"
          />
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import { setMuteExpiry } from '@/lib/mutes'
import { profileRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import type { SoftMuteEntry } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'

const { locale } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const unmuting = ref<string | null>(null)

const softMutes = computed(() => (accounts.activeDid ? (settings.softMutes[accounts.activeDid] ?? []) : []))
const timed = computed(() =>
  Object.entries((accounts.activeDid && settings.muteExpiry[accounts.activeDid]) || {})
    .map(([did, e]) => ({ did, ...e }))
    .sort((a, b) => a.until.localeCompare(b.until)),
)

function removeSoft(e: SoftMuteEntry) {
  const did = accounts.activeDid
  if (!did) return
  settings.softMutes = { ...settings.softMutes, [did]: (settings.softMutes[did] ?? []).filter((x) => x.did !== e.did) }
}

async function unmuteNow(e: { did: string; handle: string }) {
  unmuting.value = e.did
  try {
    await useAgent().unmute(e.did)
    setMuteExpiry(accounts.activeDid, e, null)
  } catch (err) {
    catchError(err)
  } finally {
    unmuting.value = null
  }
}
</script>

<style scoped>
.settings-section {
  padding: 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.mute-list {
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
}

.mute-list__item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--dads-divider);
}

.mute-list__name {
  flex: 1;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}
</style>
