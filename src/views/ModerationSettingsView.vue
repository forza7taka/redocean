<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('settings.moderation')" />
    <div v-if="!prefs" class="d-flex justify-center pa-8"><v-progress-circular indeterminate /></div>
    <template v-else>
      <section class="settings-section">
        <v-switch
          :model-value="prefs.moderationPrefs.adultContentEnabled"
          :label="$t('moderation.adultContent')"
          :hint="adultLocked ? undefined : $t('moderation.adultContentHint')"
          :persistent-hint="!adultLocked"
          :hide-details="adultLocked"
          :disabled="adultLocked"
          :aria-describedby="adultLocked ? 'adult-locked' : undefined"
          color="primary"
          :loading="saving === 'adult'"
          @update:model-value="setAdult"
        />
        <i18n-t v-if="adultLocked" id="adult-locked" keypath="moderation.adultContentLocked" tag="p" class="text-body-medium mb-0">
          <template #link><a href="https://bsky.app/moderation" target="_blank" rel="noopener noreferrer">bsky.app</a></template>
        </i18n-t>
      </section>
      <section class="settings-section">
        <h2 class="section-title">{{ $t('moderation.contentFilters') }}</h2>
        <div v-for="label in CONFIGURABLE" :key="label" class="label-row">
          <div class="label-row__name">
            <strong>{{ $t(`moderation.labelNames.${label}`) }}</strong>
            <p class="text-body-small text-medium-emphasis mb-0">{{ $t(`moderation.labelDescriptions.${label}`) }}</p>
          </div>
          <v-btn-toggle
            :model-value="valueOf(label)"
            :disabled="isAdult(label) && !prefs.moderationPrefs.adultContentEnabled"
            mandatory
            density="comfortable"
            variant="outlined"
            divided
            color="primary"
            :aria-label="$t(`moderation.labelNames.${label}`)"
            @update:model-value="(v) => setLabel(label, v)"
          >
            <v-btn value="hide">{{ $t('moderation.prefHide') }}</v-btn>
            <v-btn value="warn">{{ $t('moderation.prefWarn') }}</v-btn>
            <v-btn value="ignore">{{ $t('moderation.prefShow') }}</v-btn>
          </v-btn-toggle>
        </div>
      </section>
      <section v-if="settings.features.labelers" class="settings-section">
        <h2 class="section-title">{{ $t('moderationPlus.labelers') }}</h2>
        <p class="text-body-medium">{{ $t('moderationPlus.labelersHelp') }}</p>
        <v-list lines="two" role="none" class="labeler-list">
          <v-list-item
            v-for="l in labelerViews"
            :key="l.did"
            :to="{ name: 'labeler', params: { did: l.did } }"
            :title="l.view?.creator.displayName || l.view?.creator.handle || l.did"
            :subtitle="l.view ? '@' + l.view.creator.handle : ''"
            append-icon="mdi-chevron-right"
          >
            <template #prepend>
              <UserAvatar :profile="l.view?.creator" :size="40" :link="false" class="mr-3" />
            </template>
          </v-list-item>
        </v-list>
        <v-form class="add-labeler" @submit.prevent="openLabeler">
          <v-text-field
            v-model="labelerHandle"
            :label="$t('moderationPlus.labelerHandle')"
            prepend-inner-icon="mdi-shield-plus-outline"
            density="comfortable"
            :hint="$t('moderationPlus.labelerHandleHint')"
            persistent-hint
            autocomplete="off"
            autocapitalize="off"
          />
          <v-btn type="submit" variant="outlined" class="mt-1" :disabled="!labelerHandle.trim()">{{ $t('moderationPlus.open') }}</v-btn>
        </v-form>
      </section>
      <section v-else class="settings-section">
        <h2 class="section-title">{{ $t('moderation.labelers') }}</h2>
        <p class="text-body-medium">{{ $t('moderation.labelersHelp') }}</p>
        <ul class="mt-2">
          <li v-for="l in prefs.moderationPrefs.labelers" :key="l.did">
            <code>{{ l.did }}</code>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDocumentVisibility } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { LABELS } from '@atproto/api'
import type { Agent, LabelPreference } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import type { LabelerViewDetailed } from '@/lib/labelers'
import { fetchPreferences, useBskyStore } from '@/stores/bsky'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { IS_NATIVE_APP } from '@/lib/platform'
import { useCatchError } from '@/common/catchError'

// Bluesky 公式ラベラーの設定可能なラベル (app.bsky.actor.defs#contentLabelPref)
const CONFIGURABLE = ['porn', 'sexual', 'nudity', 'graphic-media'] as const
type ConfigurableLabel = (typeof CONFIGURABLE)[number]

const bsky = useBskyStore()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const router = useRouter()
const { catchError } = useCatchError()
const saving = ref<string | null>(null)
const prefs = computed(() => bsky.prefs)

/**
 * アプリ版では、成人向けの表示をオンにできない (オフにはできる。#291)。
 * App Store の決まり (1.2) は、利用者がウェブサイトでオンにしたときだけ表示することを求めている。公式アプリも同じ
 */
const adultLocked = computed(() => IS_NATIVE_APP && !prefs.value?.moderationPrefs.adultContentEnabled)

// 案内したウェブの設定で変えて戻ってきたときに、画面に反映する。失敗したら今の値のままにする
let changes = 0
async function refresh() {
  if (saving.value) return
  const version = ++changes
  try {
    const loaded = await fetchPreferences(useAgent())
    // 読み込んでいる間に、アカウントを切り替えた・この画面で変えたときは使わない
    if (!saving.value && loaded.userDid === accounts.activeDid && version === changes) bsky.apply(loaded)
  } catch {
    // 次に開いたときにまた読む
  }
}
onMounted(refresh)
// 画面を離れたあとに届いた結果で、ほかの画面での変更を戻さない
onBeforeUnmount(() => changes++)
const visibility = useDocumentVisibility()
watch(visibility, (v) => v === 'visible' && refresh())

const isAdult = (label: ConfigurableLabel) => LABELS[label].flags.includes('adult')
const valueOf = (label: ConfigurableLabel) => prefs.value?.moderationPrefs.labels[label] ?? LABELS[label].defaultSetting ?? 'warn'

async function save(key: string, fn: (agent: Agent) => Promise<unknown>) {
  saving.value = key
  changes++
  try {
    await fn(useAgent())
    await bsky.loadPreferences()
  } catch (e) {
    catchError(e)
  } finally {
    saving.value = null
  }
}

// 購読中のラベラーの名前・アイコン (取得できなくても DID で表示する)
const labelerProfiles = ref<Record<string, LabelerViewDetailed['creator']>>({})
const labelerViews = computed(() =>
  (prefs.value?.moderationPrefs.labelers ?? []).map((l) => ({
    did: l.did,
    view: labelerProfiles.value[l.did] ? { creator: labelerProfiles.value[l.did]! } : null,
  })),
)
watch(
  () => (settings.features.labelers ? (prefs.value?.moderationPrefs.labelers ?? []).map((l) => l.did).join(',') : ''),
  async (joined) => {
    const dids = joined ? joined.split(',').filter((d) => !labelerProfiles.value[d]) : []
    if (!dids.length) return
    try {
      const { data } = await useAgent().app.bsky.labeler.getServices({ dids })
      const next = { ...labelerProfiles.value }
      for (const v of data.views) next[(v as LabelerViewDetailed).creator.did] = (v as LabelerViewDetailed).creator
      labelerProfiles.value = next
    } catch {
      // 名前が取れなくても DID で表示する
    }
  },
  { immediate: true },
)

const labelerHandle = ref('')
function openLabeler() {
  const h = labelerHandle.value.trim().replace(/^@/, '')
  if (h) router.push({ name: 'labeler', params: { did: h } })
}

const setAdult = (v: boolean | null) => save('adult', (agent) => agent.setAdultContentEnabled(Boolean(v)))
const setLabel = (label: ConfigurableLabel, v: LabelPreference | null) => v && save(label, (agent) => agent.setContentLabelPref(label, v))
</script>

<style scoped>
.settings-section {
  padding: 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 12px 0;
}

.label-row__name {
  flex: 1 1 220px;
}

.labeler-list {
  margin: 0 -16px;
}

.add-labeler {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: flex-start;
  margin-top: 8px;
}

.add-labeler .v-text-field {
  flex: 1 1 220px;
}
</style>
