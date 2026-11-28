<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('login.title')" :back="false" />

    <section v-if="accounts.accounts.length" class="pa-4" :aria-labelledby="`${uid}-accounts`">
      <h2 :id="`${uid}-accounts`" class="section-title">{{ $t('login.accounts') }}</h2>
      <v-list lines="two" class="account-list">
        <v-list-item
          v-for="(a, i) in accounts.accounts"
          :key="a.did"
          :active="a.did === accounts.activeDid && Boolean(a.session)"
          :title="a.displayName || a.handle"
          :subtitle="`@${a.handle}`"
          @click="a.session ? choose(a.did) : prefill(a)"
        >
          <template #prepend>
            <v-avatar
              :style="colorOf(a.did) ? { outline: `3px solid ${colorOf(a.did)}`, outlineOffset: '2px' } : null"
              color="surface-variant"
            >
              <v-img v-if="a.avatar" :src="a.avatar" alt="" cover />
              <v-icon v-else icon="mdi-account" />
            </v-avatar>
          </template>
          <template #append>
            <v-chip v-if="!a.session" size="small" class="mr-2">{{ $t('login.signedOut') }}</v-chip>
            <v-menu>
              <template #activator="{ props: menuProps }">
                <v-btn
                  v-bind="menuProps"
                  icon="mdi-dots-vertical"
                  variant="text"
                  :aria-label="$t('login.accountMenu', { handle: a.handle })"
                  @click.stop
                />
              </template>
              <v-list density="compact">
                <v-list-item v-if="i > 0" prepend-icon="mdi-arrow-up" :title="$t('login.moveUp')" @click="accounts.move(i, i - 1)" />
                <v-list-item
                  v-if="i < accounts.accounts.length - 1"
                  prepend-icon="mdi-arrow-down"
                  :title="$t('login.moveDown')"
                  @click="accounts.move(i, i + 1)"
                />
                <v-list-item v-if="a.session" prepend-icon="mdi-logout" :title="$t('login.logout')" @click="signOut(a.did)" />
                <v-list-item
                  prepend-icon="mdi-delete-outline"
                  base-color="error"
                  :title="$t('login.remove')"
                  @click="removeAccount(a.did)"
                />
              </v-list>
            </v-menu>
          </template>
        </v-list-item>
      </v-list>
    </section>

    <section class="pa-4" :aria-labelledby="`${uid}-add`">
      <h2 :id="`${uid}-add`" class="section-title">{{ accounts.accounts.length ? $t('login.addAccount') : $t('login.signIn') }}</h2>
      <v-form ref="form" @submit.prevent="submit">
        <v-text-field
          v-model="identifier"
          :label="$t('login.identifier')"
          :hint="$t('login.identifierHint')"
          persistent-hint
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          variant="outlined"
          :rules="[required]"
          class="mb-4"
        />
        <v-text-field
          v-model="password"
          :label="$t('login.appPassword')"
          type="password"
          autocomplete="current-password"
          variant="outlined"
          :rules="[required]"
          :hint="looksLikeAppPassword ? '' : $t('login.appPasswordHint')"
          persistent-hint
          class="mb-4"
        />
        <v-text-field
          v-if="needsAuthFactor"
          v-model="authFactorToken"
          :label="$t('login.authFactor')"
          :hint="$t('login.authFactorHint')"
          persistent-hint
          autocomplete="one-time-code"
          variant="outlined"
          class="mb-4"
        />
        <v-expansion-panels variant="accordion" class="mb-4">
          <v-expansion-panel :title="$t('login.advanced')">
            <v-expansion-panel-text>
              <v-combobox
                v-model="service"
                :items="['https://bsky.social']"
                :label="$t('login.server')"
                :hint="$t('login.serverHint')"
                persistent-hint
                variant="outlined"
                clearable
              />
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
        <v-alert v-if="error" type="error" variant="tonal" class="mb-4" role="alert">{{ error }}</v-alert>
        <v-btn type="submit" color="primary" variant="flat" size="large" block :loading="busy">{{ $t('login.submit') }}</v-btn>
      </v-form>
      <p class="mt-4 text-body-small">
        <a href="https://bsky.app/settings/app-passwords" target="_blank" rel="noopener noreferrer">{{ $t('login.createAppPassword') }}</a>
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import { login } from '@/lib/agent'
import { activateAccount, signOutAccount } from '@/lib/session'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import type { VForm } from 'vuetify/components'
import { asError } from '@/types'
import type { Account } from '@/types'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const uid = useId()

const identifier = ref('')
const password = ref('')
const authFactorToken = ref('')
const service = ref('')
const needsAuthFactor = ref(false)
const busy = ref(false)
const error = ref('')
const form = ref<VForm | null>(null)

const required = (v: unknown) => Boolean(v && String(v).trim()) || t('common.required')
const looksLikeAppPassword = computed(() => !password.value || /^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/i.test(password.value))
const colorOf = (did: string) => settings.prefsFor(did).color

function prefill(account: Account) {
  identifier.value = account.handle
  service.value = account.service === 'https://bsky.social' ? '' : account.service
}

function goNext() {
  const redirect =
    typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') && !route.query.redirect.startsWith('//')
      ? route.query.redirect
      : '/home'
  router.push(redirect)
}

async function submit() {
  const result = await form.value?.validate()
  if (!result) return
  const { valid } = result
  if (!valid) return
  busy.value = true
  error.value = ''
  try {
    const agent = await login({
      service: service.value,
      identifier: identifier.value,
      password: password.value,
      authFactorToken: authFactorToken.value,
    })
    password.value = ''
    authFactorToken.value = ''
    needsAuthFactor.value = false
    await activateAccount(agent.session!.did)
    goNext()
  } catch (e) {
    const err = asError(e)
    if (err.error === 'AuthFactorTokenRequired') {
      needsAuthFactor.value = true
      error.value = t('login.authFactorRequired')
    } else if (err.status === 401) {
      error.value = t('login.invalid')
    } else {
      error.value = err.message ?? String(e)
    }
  } finally {
    busy.value = false
  }
}

async function choose(did: string) {
  try {
    await activateAccount(did)
    goNext()
  } catch (e) {
    catchError(e)
  }
}

async function signOut(did: string) {
  await signOutAccount(did)
}

async function removeAccount(did: string) {
  await signOutAccount(did)
  accounts.removeAccount(did)
  delete settings.accountPrefs[did]
}
</script>
