<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('login.title')" :back="false" />

    <section v-if="accounts.accounts.length" class="pa-4" :aria-labelledby="`${uid}-accounts`">
      <h2 :id="`${uid}-accounts`" class="section-title">{{ $t('login.accounts') }}</h2>
      <v-list lines="two" class="account-list">
        <v-list-item
          v-for="(a, i) in accounts.accounts"
          :key="a.did"
          :active="a.did === accounts.activeDid && isSignedIn(a)"
          :title="a.displayName || a.handle"
          :subtitle="`@${a.handle}`"
          @click="isSignedIn(a) ? choose(a.did) : prefill(a)"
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
            <v-chip v-if="!isSignedIn(a)" size="small" class="mr-2">{{ $t('login.signedOut') }}</v-chip>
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
                <v-list-item v-if="isSignedIn(a)" prepend-icon="mdi-logout" :title="$t('login.logout')" @click="signOut(a.did)" />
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

      <!-- ログインの前に、Bluesky の規約への同意と redocean のプライバシーポリシーを示す (#233。Google Play の UGC のポリシー) -->
      <div class="login-terms text-body-small mb-4">
        <i18n-t keypath="login.termsText" tag="p" class="mb-1">
          <template #tos>
            <a :href="BLUESKY_TOS_URL" target="_blank" rel="noopener noreferrer">{{ $t('login.termsTos') }}</a>
          </template>
          <template #guidelines>
            <a :href="BLUESKY_GUIDELINES_URL" target="_blank" rel="noopener noreferrer">{{ $t('login.termsGuidelines') }}</a>
          </template>
        </i18n-t>
        <i18n-t keypath="login.privacyText" tag="p">
          <template #privacy>
            <router-link :to="{ name: 'privacypolicy' }">{{ $t('login.privacyLink') }}</router-link>
          </template>
        </i18n-t>
      </div>

      <!-- OAuth: パスワードを redocean に入力せず、Bluesky の画面で許可する (推奨) -->
      <v-form v-if="oauthEnabled" class="mb-6" @submit.prevent="submitOAuth">
        <h3 class="text-body-large font-weight-bold mb-1">{{ $t('login.oauthTitle') }}</h3>
        <p class="text-body-small text-medium-emphasis mb-3">{{ $t('login.oauthHelp') }}</p>
        <p v-if="IS_ANDROID_APP" class="text-body-small text-medium-emphasis mb-3">{{ $t('login.oauthAppHint') }}</p>
        <v-text-field
          v-model="oauthHandle"
          :label="$t('login.oauthHandle')"
          :hint="$t('login.oauthHandleHint')"
          persistent-hint
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          variant="outlined"
          :rules="[required]"
          class="mb-4"
        />
        <v-alert v-if="oauthErrorText" type="error" variant="tonal" class="mb-4" role="alert">{{ oauthErrorText }}</v-alert>
        <v-btn type="submit" color="primary" variant="flat" size="large" block prepend-icon="mdi-butterfly" :loading="oauthBusy">
          {{ $t('login.oauthSubmit') }}
        </v-btn>
      </v-form>

      <h3 v-if="oauthEnabled" class="text-body-large font-weight-bold mb-1">{{ $t('login.appPasswordTitle') }}</h3>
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
        <v-btn type="submit" color="primary" :variant="submitVariant" size="large" block :loading="busy">{{ $t('login.submit') }}</v-btn>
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
import { BLUESKY_GUIDELINES_URL, BLUESKY_TOS_URL } from '@/lib/legalLinks'
import { login, loginWithOAuth } from '@/lib/agent'
import { oauthAvailable, safeRedirectPath } from '@/lib/oauth-env'
import { IS_ANDROID_APP } from '@/lib/platform'
import { takeOAuthError } from '@/lib/bootstrap'
import { activateAccount, signOutAccount } from '@/lib/session'
import { useAccountsStore } from '@/stores/accounts'
import { SPACE_FEATURES, useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import type { VForm } from 'vuetify/components'
import { asError, isSignedIn } from '@/types'
import type { Account } from '@/types'

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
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

// OAuth ログイン (本番のオリジンと開発用の 127.0.0.1 / localhost でのみ使える)
const oauthEnabled = oauthAvailable(window.location)
// OAuth が使えるときは、アプリパスワードのログインボタンを控えめにする
const submitVariant: 'outlined' | 'flat' = oauthEnabled ? 'outlined' : 'flat'
const oauthHandle = ref('')
const oauthBusy = ref(false)
const oauthErrorText = ref(takeOAuthError() ? t('login.oauthFailed') : '')

async function submitOAuth() {
  if (!oauthHandle.value.trim()) return
  oauthBusy.value = true
  oauthErrorText.value = ''
  const redirect = safeRedirectPath(route.query.redirect)
  try {
    // ブラウザ版は Bluesky の認可画面へ移動するため、ここには戻らない。
    // アプリ版は外部のブラウザで開き、戻ってきたら androidApp.ts がログインを完了する
    // スペースを使う機能がオンなら、スペースの権限も求める (#217〜#221)
    const withSpaces = SPACE_FEATURES.some((k) => settings.features[k])
    await loginWithOAuth(oauthHandle.value, redirect, locale.value, withSpaces)
    oauthBusy.value = false
  } catch (e) {
    oauthErrorText.value = t('login.oauthStartFailed', { message: asError(e).message ?? String(e) })
    oauthBusy.value = false
  }
}

const required = (v: unknown) => Boolean(v && String(v).trim()) || t('common.required')
const looksLikeAppPassword = computed(() => !password.value || /^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/i.test(password.value))
const colorOf = (did: string) => settings.prefsFor(did).color

function prefill(account: Account) {
  identifier.value = account.handle
  oauthHandle.value = account.handle
  service.value = account.service === 'https://bsky.social' ? '' : account.service
}

function goNext() {
  router.push(safeRedirectPath(route.query.redirect))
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
    await activateAccount(agent.assertDid)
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
