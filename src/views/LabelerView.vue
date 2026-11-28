<template>
  <div class="page page--narrow">
    <PageHeader :title="labeler ? labeler.creator.displayName || labeler.creator.handle : $t('moderationPlus.labeler')" />

    <v-alert v-if="error" type="error" variant="tonal" class="ma-4">{{ error }}</v-alert>
    <div v-else-if="!labeler" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate color="primary" :aria-label="$t('common.loading')" />
    </div>

    <template v-else>
      <section class="labeler-head">
        <UserAvatar :profile="labeler.creator" :size="64" />
        <div class="labeler-head__body">
          <h2 class="labeler-head__name">
            {{ labeler.creator.displayName || labeler.creator.handle }}
            <v-chip v-if="official" size="x-small" class="ml-1">{{ $t('moderationPlus.official') }}</v-chip>
          </h2>
          <router-link :to="profileRoute(labeler.creator.handle)" class="labeler-head__handle">{{
            '@' + labeler.creator.handle
          }}</router-link>
          <p v-if="labeler.likeCount" class="labeler-head__likes">
            {{ $t('moderationPlus.likes', { n: formatCount(labeler.likeCount, locale) }) }}
          </p>
        </div>
      </section>
      <div class="px-4 pb-4">
        <p v-if="labeler.creator.description" class="labeler-head__desc">{{ labeler.creator.description }}</p>
        <p v-if="official" class="text-body-small text-medium-emphasis mb-0">{{ $t('moderationPlus.officialNote') }}</p>
        <v-btn
          v-else
          :color="subscribed ? undefined : 'primary'"
          :variant="subscribed ? 'outlined' : 'flat'"
          :prepend-icon="subscribed ? 'mdi-close' : 'mdi-plus'"
          :loading="saving === 'subscribe'"
          @click="toggleSubscribe"
        >
          {{ subscribed ? $t('moderationPlus.unsubscribe') : $t('moderationPlus.subscribe') }}
        </v-btn>
      </div>

      <section class="settings-section">
        <h2 class="section-title">{{ $t('moderationPlus.labels') }}</h2>
        <p v-if="!subscribed" class="text-body-medium">{{ $t('moderationPlus.subscribeToConfigure') }}</p>
        <p v-if="definitions.length === 0" class="text-medium-emphasis mb-0">{{ $t('moderationPlus.noLabels') }}</p>
        <div v-for="def in definitions" :key="def.identifier" class="label-row">
          <div class="label-row__name">
            <strong>{{ labelStrings(def, locale).name }}</strong>
            <p class="text-body-small text-medium-emphasis mb-0">{{ labelStrings(def, locale).description }}</p>
            <p v-if="!isConfigurableLabel(def)" class="text-body-small text-medium-emphasis mb-0">
              {{ $t('moderationPlus.notConfigurable') }}
            </p>
            <p v-else-if="adultLocked(def)" class="text-body-small text-medium-emphasis mb-0">{{ $t('moderationPlus.adultRequired') }}</p>
          </div>
          <v-btn-toggle
            v-if="subscribed && isConfigurableLabel(def)"
            :model-value="labelPrefOf(bsky.prefs, did, def)"
            :disabled="adultLocked(def) || saving === def.identifier"
            mandatory
            density="comfortable"
            variant="outlined"
            divided
            color="primary"
            :aria-label="labelStrings(def, locale).name"
            @update:model-value="(v: LabelPreference | null) => setLabel(def.identifier, v)"
          >
            <v-btn value="hide">{{ $t('moderation.prefHide') }}</v-btn>
            <v-btn value="warn">{{ $t('moderation.prefWarn') }}</v-btn>
            <v-btn value="ignore">{{ $t('moderation.prefShow') }}</v-btn>
          </v-btn-toggle>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AppBskyLabelerDefs } from '@atproto/api'
import type { InterpretedLabelValueDefinition, LabelPreference } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import { formatCount } from '@/lib/format'
import { paramString, profileRoute } from '@/lib/uri'
import {
  isConfigurableLabel,
  isOfficialLabeler,
  isSubscribedLabeler,
  labelPrefOf,
  labelStrings,
  labelerDefinitions,
  needsAdultContent,
} from '@/lib/labelers'
import type { LabelerViewDetailed } from '@/lib/labelers'
import { useBskyStore } from '@/stores/bsky'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'

const route = useRoute()
const { t, locale } = useI18n()
const bsky = useBskyStore()
const { catchError } = useCatchError()
const toast = useToast()

// KeepAlive で画面ごとにインスタンスが分かれるため、対象は生成時に一度だけ読む
const param = paramString(route.params.did)
const did = ref(param)
const labeler = ref<LabelerViewDetailed | null>(null)
const error = ref('')
const saving = ref<string | null>(null)

const official = computed(() => isOfficialLabeler(did.value))
const subscribed = computed(() => isSubscribedLabeler(bsky.prefs, did.value))
const definitions = computed(() => (labeler.value ? labelerDefinitions(labeler.value) : []))
const adultLocked = (def: InterpretedLabelValueDefinition) => needsAdultContent(def) && !bsky.prefs?.moderationPrefs.adultContentEnabled

async function load() {
  try {
    const agent = useAgent()
    if (!did.value.startsWith('did:')) did.value = (await agent.resolveHandle({ handle: did.value })).data.did
    const { data } = await agent.app.bsky.labeler.getServices({ dids: [did.value], detailed: true })
    const view = data.views.find((v) => AppBskyLabelerDefs.isLabelerViewDetailed(v))
    if (!view) throw new Error(t('moderationPlus.notLabeler'))
    labeler.value = view as LabelerViewDetailed
  } catch (e) {
    error.value = asError(e).message ?? String(e)
  }
}

async function save(key: string, fn: () => Promise<unknown>) {
  saving.value = key
  try {
    await fn()
    await bsky.loadPreferences()
    return true
  } catch (e) {
    catchError(e)
    return false
  } finally {
    saving.value = null
  }
}

async function toggleSubscribe() {
  if (official.value) return
  const wasSubscribed = subscribed.value
  const ok = await save('subscribe', () => (wasSubscribed ? useAgent().removeLabeler(did.value) : useAgent().addLabeler(did.value)))
  if (ok) toast.success(t(wasSubscribed ? 'moderationPlus.unsubscribed' : 'moderationPlus.subscribed'))
}

function setLabel(identifier: string, v: LabelPreference | null) {
  if (v) save(identifier, () => useAgent().setContentLabelPref(identifier, v, did.value))
}

onMounted(load)
</script>

<style scoped>
.labeler-head {
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 16px;
}

.labeler-head__body {
  min-width: 0;
}

.labeler-head__name {
  margin: 0;
  font-size: var(--font-size-24, 1.5rem);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.labeler-head__handle {
  overflow-wrap: anywhere;
}

.labeler-head__likes {
  margin: 0;
  color: var(--dads-text-sub);
  font-size: var(--font-size-14);
}

.labeler-head__desc {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.settings-section {
  padding: 16px;
  border-top: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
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
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
