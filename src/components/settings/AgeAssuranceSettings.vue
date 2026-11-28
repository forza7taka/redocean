<template>
  <section class="age-assurance" aria-labelledby="age-assurance-title">
    <h3 id="age-assurance-title" class="subsection-title">{{ $t('ageAssurance.title') }}</h3>
    <p class="text-body-medium mb-2">{{ $t('ageAssurance.help') }}</p>
    <p class="text-body-small text-medium-emphasis mb-4">{{ $t('ageAssurance.privacy') }}</p>

    <v-alert v-if="configError" type="warning" variant="tonal" density="compact" class="mb-4">
      {{ $t('ageAssurance.configFailed') }}
      <template #append>
        <v-btn variant="text" size="small" @click="loadConfig">{{ $t('common.retry') }}</v-btn>
      </template>
    </v-alert>

    <v-autocomplete
      v-model="country"
      :items="countries"
      :label="$t('ageAssurance.country')"
      :hint="countryHint"
      persistent-hint
      variant="outlined"
      auto-select-first
      class="mb-2"
    />
    <v-select
      v-if="regionCodes.length"
      v-model="region"
      :items="regionItems"
      :label="$t('ageAssurance.region')"
      variant="outlined"
      class="mb-2"
    />

    <v-alert v-if="country && config" :type="regionConfig ? 'info' : 'success'" variant="tonal" density="compact" class="mb-4">
      <template v-if="regionConfig">{{ $t('ageAssurance.required', { age: regionConfig.minAccessAge }) }}</template>
      <template v-else>{{ $t('ageAssurance.notRequired') }}</template>
    </v-alert>

    <v-btn variant="outlined" prepend-icon="mdi-account-check-outline" :disabled="!country" :loading="loadingState" @click="checkState">
      {{ $t('ageAssurance.checkState') }}
    </v-btn>

    <div v-if="state" class="age-assurance__state mt-4" role="status">
      <dl>
        <div>
          <dt>{{ $t('ageAssurance.status') }}</dt>
          <dd>{{ $t(`ageAssurance.statusValues.${status}`) }}</dd>
        </div>
        <div>
          <dt>{{ $t('ageAssurance.access') }}</dt>
          <dd>{{ $t(`ageAssurance.accessValues.${access}`) }}</dd>
        </div>
        <div v-if="lastInitiated">
          <dt>{{ $t('ageAssurance.lastInitiatedAt') }}</dt>
          <dd>{{ lastInitiated }}</dd>
        </div>
      </dl>
      <p v-if="status === 'pending'" class="text-body-small mb-0">{{ $t('ageAssurance.pendingHelp') }}</p>
    </div>
    <p v-else-if="stateError" class="text-body-small text-error mt-2 mb-0" role="alert">{{ $t('ageAssurance.stateFailed') }}</p>

    <v-form v-if="state && canStart" class="mt-4" @submit.prevent="begin">
      <h4 class="age-assurance__form-title">{{ status === 'pending' ? $t('ageAssurance.resend') : $t('ageAssurance.begin') }}</h4>
      <p class="text-body-small text-medium-emphasis mb-2">{{ $t('ageAssurance.beginHelp') }}</p>
      <v-text-field
        v-model="email"
        type="email"
        autocomplete="email"
        :label="$t('ageAssurance.email')"
        :hint="$t('ageAssurance.emailHint')"
        persistent-hint
        variant="outlined"
        :error-messages="emailTouched && !emailOk ? $t('ageAssurance.errors.invalidEmail') : undefined"
        class="mb-2"
        @blur="emailTouched = true"
      />
      <v-btn type="submit" color="primary" variant="flat" :loading="beginning" :disabled="!emailOk">
        {{ status === 'pending' ? $t('ageAssurance.resend') : $t('ageAssurance.begin') }}
      </v-btn>
      <p v-if="beginError" class="text-body-small text-error mt-2 mb-0" role="alert">{{ $t(`ageAssurance.errors.${beginError}`) }}</p>
    </v-form>
    <p v-if="begun" class="text-body-small mt-2 mb-0" role="status">{{ $t('ageAssurance.begun') }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAgent } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import {
  beginErrorKey,
  beginLanguage,
  canBegin,
  countryOptions,
  defaultCountry,
  findRegionConfig,
  isPlausibleEmail,
  normalizeAccess,
  normalizeStatus,
  regionCodesOf,
} from '@/lib/ageAssurance'
import type { AgeAssuranceConfig, AgeAssuranceState, BeginErrorKey } from '@/lib/ageAssurance'

const { t, locale } = useI18n()
const accounts = useAccountsStore()

const config = ref<AgeAssuranceConfig | null>(null)
const configError = ref(false)
const country = ref<string | null>(defaultCountry(typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])))
const region = ref<string | null>(null)
const state = ref<AgeAssuranceState | null>(null)
const stateError = ref(false)
const loadingState = ref(false)
/** 入力されたメールアドレス (送るだけで、どこにも保存しない) */
const email = ref(accounts.active?.session?.email ?? '')
const emailTouched = ref(false)
const beginning = ref(false)
const beginError = ref<BeginErrorKey | null>(null)
const begun = ref(false)

const countries = computed(() => countryOptions(locale.value))
const regionCodes = computed(() => regionCodesOf(config.value, country.value))
const regionItems = computed(() => [
  { title: t('ageAssurance.regionOther'), value: null },
  ...regionCodes.value.map((c) => ({ title: c, value: c })),
])
const regionConfig = computed(() => findRegionConfig(config.value, country.value, region.value))
const countryHint = computed(() => (country.value ? '' : t('ageAssurance.countryHint')))
const status = computed(() => normalizeStatus(state.value?.status))
const access = computed(() => normalizeAccess(state.value?.access))
const lastInitiated = computed(() => {
  const at = state.value?.lastInitiatedAt
  return at ? new Date(at).toLocaleString(locale.value) : ''
})
const canStart = computed(() => canBegin(regionConfig.value, state.value))
const emailOk = computed(() => isPlausibleEmail(email.value))

// 国・地域を変えたら、前の結果は消す
watch(country, () => {
  region.value = null
})
watch([country, region], () => {
  state.value = null
  stateError.value = false
  beginError.value = null
  begun.value = false
})

async function loadConfig() {
  configError.value = false
  try {
    const { data } = await useAgent().app.bsky.ageassurance.getConfig()
    config.value = data
  } catch {
    configError.value = true
  }
}

async function loadEmail() {
  // OAuth ではセッションにメールアドレスがないため、取得できれば使う (取得できなくても入力できる)
  if (email.value) return
  try {
    const { data } = await useAgent().com.atproto.server.getSession()
    if (data.email && !email.value) email.value = data.email
  } catch {
    // 入力してもらう
  }
}

onMounted(() => {
  void loadConfig()
  void loadEmail()
})

async function checkState() {
  if (!country.value) return
  loadingState.value = true
  stateError.value = false
  try {
    const { data } = await useAgent().app.bsky.ageassurance.getState({
      countryCode: country.value,
      ...(region.value ? { regionCode: region.value } : {}),
    })
    state.value = data.state
  } catch {
    stateError.value = true
  } finally {
    loadingState.value = false
  }
}

async function begin() {
  emailTouched.value = true
  if (!country.value || !emailOk.value) return
  beginning.value = true
  beginError.value = null
  begun.value = false
  try {
    const { data } = await useAgent().app.bsky.ageassurance.begin({
      email: email.value.trim(),
      language: beginLanguage(locale.value),
      countryCode: country.value,
      ...(region.value ? { regionCode: region.value } : {}),
    })
    state.value = data
    begun.value = true
  } catch (e) {
    beginError.value = beginErrorKey(e)
  } finally {
    beginning.value = false
  }
}
</script>

<style scoped>
.age-assurance {
  margin-top: 16px;
}

.age-assurance__state {
  border: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
  padding: 12px 16px;
}

.age-assurance__state dl {
  margin: 0 0 4px;
}

.age-assurance__state dl > div {
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  padding: 2px 0;
}

.age-assurance__state dt {
  font-weight: 700;
  min-width: 7em;
}

.age-assurance__state dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.age-assurance__form-title {
  font-size: var(--font-size-16, 1rem);
  font-weight: 700;
  margin: 0 0 4px;
}
</style>
