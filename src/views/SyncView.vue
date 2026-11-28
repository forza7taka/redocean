<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('sync.title')" />
    <div class="pa-4">
      <v-alert v-if="!enabled" type="info" variant="tonal">{{ $t('sync.disabled') }}</v-alert>
      <template v-else>
        <p class="text-body-medium mb-4">{{ $t('sync.help') }}</p>
        <template v-if="!user">
          <v-btn color="primary" variant="flat" prepend-icon="mdi-google" :loading="busy" @click="signIn">{{
            $t('sync.signInGoogle')
          }}</v-btn>
        </template>
        <template v-else>
          <p class="mb-4">{{ $t('sync.signedIn') }}</p>
          <div class="d-flex flex-wrap ga-2">
            <v-btn
              variant="flat"
              color="primary"
              prepend-icon="mdi-cloud-upload-outline"
              :loading="busy"
              @click="run(upload, 'sync.uploaded')"
              >{{ $t('sync.upload') }}</v-btn
            >
            <v-btn variant="outlined" prepend-icon="mdi-cloud-download-outline" :loading="busy" @click="run(download, 'sync.downloaded')">{{
              $t('sync.download')
            }}</v-btn>
            <v-btn variant="text" prepend-icon="mdi-logout" @click="signOut">{{ $t('sync.signOut') }}</v-btn>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Parse from 'parse'
import PageHeader from '@/components/common/PageHeader.vue'
import { useParseSettings, parseEnabled, currentParseUser } from '@/common/parseSettings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { catchError } = useCatchError()
const toast = useToast()
const { upload, download } = useParseSettings()
const enabled = parseEnabled()
const user = ref<Parse.User | null>(null)
const busy = ref(false)

async function run(fn: () => Promise<unknown>, messageKey: string) {
  busy.value = true
  try {
    await fn()
    toast.success(t(messageKey))
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
}

async function signIn() {
  busy.value = true
  try {
    // OAuth の CSRF 対策として state を発行し、戻ってきたときに照合する
    const url = await Parse.Cloud.run('GoogleSignIn')
    const target = new URL(url)
    if (target.protocol !== 'https:' || target.hostname !== 'accounts.google.com') {
      throw new Error('Unexpected sign-in URL')
    }
    if (!target.searchParams.has('state')) target.searchParams.set('state', crypto.randomUUID())
    sessionStorage.setItem('redocean-oauth-state', target.searchParams.get('state') ?? '')
    window.location.href = target.href
  } catch (e) {
    busy.value = false
    catchError(e)
  }
}

async function signOut() {
  await Parse.User.logOut()
  user.value = null
}

onMounted(async () => {
  if (!enabled) return
  user.value = currentParseUser()
  const code = route.query.code
  if (user.value || !code) return
  const expected = sessionStorage.getItem('redocean-oauth-state')
  sessionStorage.removeItem('redocean-oauth-state')
  // コードを URL から消しておく (履歴や Referer に残さない)
  router.replace({ name: 'sync' })
  if (!expected || route.query.state !== expected) {
    toast.error(t('sync.stateMismatch'))
    return
  }
  busy.value = true
  try {
    const tokens = await Parse.Cloud.run('GoogleGetID', { code })
    user.value = await Parse.User.logInWith('google', {
      authData: { id: tokens.id, id_token: tokens.id_token, access_token: tokens.access_token },
    })
    await download()
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
})
</script>
