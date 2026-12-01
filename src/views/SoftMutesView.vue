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

    <!-- リポストを隠す人 (#104) -->
    <section v-if="settings.features.repostFilter" class="settings-section">
      <h2 id="hidden-reposters-title" class="section-title" tabindex="-1">{{ $t('repostFilter.listTitle') }}</h2>
      <p class="text-body-medium">{{ $t('repostFilter.listHelp') }}</p>
      <p v-if="hiddenReposters.length === 0" class="text-medium-emphasis mb-0">{{ $t('repostFilter.none') }}</p>
      <ul v-else class="mute-list">
        <li v-for="e in hiddenReposters" :key="e.did" class="mute-list__item">
          <UserAvatar :profile="e" :size="36" :link="false" />
          <router-link :to="profileRoute(e.handle || e.did)" class="mute-list__name">
            <span class="d-block text-truncate font-weight-bold">{{ e.displayName || e.handle }}</span>
            <span class="d-block text-truncate text-medium-emphasis">@{{ e.handle }}</span>
          </router-link>
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            :aria-label="$t('repostFilter.remove', { name: e.handle })"
            @click="removeHiddenReposter(e)"
          />
        </li>
      </ul>
    </section>

    <section v-if="settings.features.domainMute" class="settings-section">
      <h2 class="section-title">{{ $t('domainMute.title') }}</h2>
      <p class="text-body-medium">{{ $t('domainMute.help') }}</p>
      <form class="domain-mute__form" @submit.prevent="addDomain">
        <v-text-field
          id="domain-mute-input"
          v-model="domainInput"
          :label="$t('domainMute.label')"
          :placeholder="$t('domainMute.placeholder')"
          :error-messages="domainError ? $t(`domainMute.problem.${domainError}`, { n: MAX_MUTED_DOMAINS }) : undefined"
          density="compact"
          variant="outlined"
          maxlength="2048"
          autocomplete="off"
          @update:model-value="domainError = null"
        />
        <v-btn type="submit" variant="outlined" class="domain-mute__add" :disabled="!domainInput.trim()">{{ $t('domainMute.add') }}</v-btn>
      </form>
      <p v-if="mutedDomains.length === 0" class="text-medium-emphasis mb-0">{{ $t('domainMute.none') }}</p>
      <ul v-else class="mute-list">
        <li v-for="d in mutedDomains" :key="d" class="mute-list__item">
          <span class="mute-list__name text-truncate">{{ d }}</span>
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            :aria-label="$t('domainMute.remove', { domain: d })"
            @click="removeDomain(d)"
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

    <!-- 期限付きブロック (#107) -->
    <section v-if="settings.features.timedBlock" class="settings-section">
      <h2 class="section-title">{{ $t('smallProfile.block.timedTitle') }}</h2>
      <p class="text-body-medium">{{ $t('smallProfile.block.note') }}</p>
      <p v-if="timedBlocks.length === 0" class="text-medium-emphasis mb-0">{{ $t('smallProfile.block.timedNone') }}</p>
      <ul v-else class="mute-list">
        <li v-for="e in timedBlocks" :key="e.did" class="mute-list__item">
          <router-link :to="profileRoute(e.handle || e.did)" class="mute-list__name">
            <span class="d-block text-truncate font-weight-bold">{{ e.handle ? `@${e.handle}` : e.did }}</span>
            <span class="d-block text-medium-emphasis text-body-small">{{
              $t('smallProfile.block.until', { time: new Date(e.until).toLocaleString(locale) })
            }}</span>
          </router-link>
          <v-btn
            icon="mdi-account-lock-open"
            size="small"
            variant="text"
            :loading="unblocking === e.did"
            :aria-label="$t('smallProfile.block.unblockNow', { name: e.handle || e.did })"
            @click="confirmUnblock = e"
          />
        </li>
      </ul>
    </section>

    <!-- プロフィールのブロック解除と同じく、確認してから解除する -->
    <v-dialog :model-value="Boolean(confirmUnblock)" max-width="420" @update:model-value="(v) => !v && (confirmUnblock = null)">
      <v-card :title="$t('profile.unblock')">
        <v-card-text>
          <p v-if="confirmUnblock" class="unblock-target font-weight-bold">
            {{ confirmUnblock.handle ? `@${confirmUnblock.handle}` : confirmUnblock.did }}
          </p>
          <p class="mb-0">{{ $t('profile.unblockConfirm') }}</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmUnblock = null">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" @click="unblockConfirmed">{{ $t('common.ok') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import { addMutedDomain, MAX_MUTED_DOMAINS, mutedDomainsOf, removeMutedDomain } from '@/lib/domainMute'
import type { AddDomainResult } from '@/lib/domainMute'
import { blockRkeyOf, setBlockExpiry, setMuteExpiry } from '@/lib/mutes'
import { hiddenRepostersOf, setRepostsHidden } from '@/lib/repostFilter'
import { profileRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import type { SoftMuteEntry } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

const { t, locale } = useI18n()
const toast = useToast()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const unmuting = ref<string | null>(null)

// ドメインのミュート (#193)
const domainInput = ref('')
const domainError = ref<Exclude<AddDomainResult, 'added'> | null>(null)
const mutedDomains = computed(() => mutedDomainsOf(accounts.activeDid))
function addDomain() {
  if (!accounts.activeDid) return
  const result = addMutedDomain(accounts.activeDid, domainInput.value)
  if (result !== 'added') {
    domainError.value = result
    return
  }
  domainInput.value = ''
  toast.success(t('domainMute.added'))
}
function removeDomain(domain: string) {
  if (accounts.activeDid) removeMutedDomain(accounts.activeDid, domain)
  // 押したボタンが消えるので、フォーカスを入力欄に移す
  document.getElementById('domain-mute-input')?.focus()
}

// リポストを隠す人 (#104)
const hiddenReposters = computed(() => hiddenRepostersOf(accounts.activeDid))
function removeHiddenReposter(e: SoftMuteEntry) {
  setRepostsHidden(accounts.activeDid, e, false)
  toast.success(t('repostFilter.shown'))
  // 押したボタンが消えるので、フォーカスを節の見出しに移す
  document.getElementById('hidden-reposters-title')?.focus()
}

const softMutes = computed(() => (accounts.activeDid ? (settings.softMutes[accounts.activeDid] ?? []) : []))
const timed = computed(() =>
  Object.entries((accounts.activeDid && settings.muteExpiry[accounts.activeDid]) || {})
    .map(([did, e]) => ({ did, ...e }))
    .sort((a, b) => a.until.localeCompare(b.until)),
)

const unblocking = ref<string | null>(null)
const timedBlocks = computed(() =>
  Object.entries((accounts.activeDid && settings.blockExpiry[accounts.activeDid]) || {})
    .map(([did, e]) => ({ did, ...e }))
    .sort((a, b) => a.until.localeCompare(b.until)),
)

type TimedBlock = { did: string; handle: string; uri: string }
const confirmUnblock = ref<TimedBlock | null>(null)

function unblockConfirmed() {
  const e = confirmUnblock.value
  confirmUnblock.value = null
  if (e) unblockNow(e)
}

/** 期限を待たずにブロックを解除する (自分のブロックのレコードを消す) */
async function unblockNow(e: TimedBlock) {
  const me = accounts.activeDid
  if (!me) return
  unblocking.value = e.did
  try {
    const rkey = blockRkeyOf(e.uri, me)
    const agent = useAgent()
    if (agent.did !== me) throw new Error('The active account has changed')
    if (rkey) await agent.app.bsky.graph.block.delete({ repo: me, rkey })
    setBlockExpiry(me, e, null)
    toast.success(t('smallProfile.block.unblocked'))
  } catch (err) {
    catchError(err)
  } finally {
    unblocking.value = null
  }
}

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
.domain-mute__form {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-bottom: 8px;
}

.domain-mute__add {
  flex: none;
  height: 40px;
}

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

.unblock-target {
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}

.mute-list__name {
  flex: 1;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}
</style>
