<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('settings.moderation')" />
    <div v-if="!prefs" class="d-flex justify-center pa-8"><v-progress-circular indeterminate /></div>
    <template v-else>
      <section class="settings-section">
        <v-switch
          :model-value="prefs.moderationPrefs.adultContentEnabled"
          :label="$t('moderation.adultContent')"
          :hint="$t('moderation.adultContentHint')"
          persistent-hint
          color="primary"
          :loading="saving === 'adult'"
          @update:model-value="setAdult"
        />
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
      <section class="settings-section">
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
import { computed, ref } from 'vue'
import { LABELS } from '@atproto/api'
import type { AtpAgent, LabelPreference } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import { useAgent } from '@/lib/agent'
import { useBskyStore } from '@/stores/bsky'
import { useCatchError } from '@/common/catchError'

// Bluesky 公式ラベラーの設定可能なラベル (app.bsky.actor.defs#contentLabelPref)
const CONFIGURABLE = ['porn', 'sexual', 'nudity', 'graphic-media'] as const
type ConfigurableLabel = (typeof CONFIGURABLE)[number]

const bsky = useBskyStore()
const { catchError } = useCatchError()
const saving = ref<string | null>(null)
const prefs = computed(() => bsky.prefs)

const isAdult = (label: ConfigurableLabel) => LABELS[label].flags.includes('adult')
const valueOf = (label: ConfigurableLabel) => prefs.value?.moderationPrefs.labels[label] ?? LABELS[label].defaultSetting ?? 'warn'

async function save(key: string, fn: (agent: AtpAgent) => Promise<unknown>) {
  saving.value = key
  try {
    await fn(useAgent())
    await bsky.loadPreferences()
  } catch (e) {
    catchError(e)
  } finally {
    saving.value = null
  }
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
</style>
