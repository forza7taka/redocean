<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('profile.edit')">
      <template #actions>
        <v-btn color="primary" variant="flat" :loading="busy" :disabled="!loaded" @click="save">{{ $t('common.save') }}</v-btn>
      </template>
    </PageHeader>
    <div v-if="loaded" class="pa-4">
      <div class="edit-banner" :style="bannerUrl ? { backgroundImage: `url(${bannerUrl})` } : null">
        <v-btn prepend-icon="mdi-image-edit-outline" variant="flat" size="small" @click="pickBanner()">{{
          $t('profile.changeBanner')
        }}</v-btn>
      </div>
      <div class="d-flex align-center ga-4 my-4">
        <v-avatar size="88" color="surface-variant">
          <v-img v-if="avatarUrl" :src="avatarUrl" alt="" cover />
          <v-icon v-else icon="mdi-account" size="48" />
        </v-avatar>
        <v-btn prepend-icon="mdi-camera-outline" variant="outlined" @click="pickAvatar()">{{ $t('profile.changeAvatar') }}</v-btn>
      </div>
      <v-text-field
        v-model="displayName"
        :label="$t('profile.displayName')"
        variant="outlined"
        :counter="64"
        :rules="[(v) => graphemes(v) <= 64 || $t('common.tooLong')]"
      />
      <v-text-field
        v-model="pronouns"
        :label="$t('profile.pronouns')"
        :hint="$t('profile.pronounsHint')"
        persistent-hint
        variant="outlined"
        :counter="20"
        :rules="[(v) => graphemes(v) <= 20 || $t('common.tooLong')]"
        class="mb-4"
      />
      <v-textarea
        v-model="description"
        :label="$t('profile.description')"
        variant="outlined"
        auto-grow
        rows="4"
        :counter="256"
        :rules="[(v) => graphemes(v) <= 256 || $t('common.tooLong')]"
      />
      <ProfileLinksEditor v-if="settings.features.profileLinks" v-model="links" :loaded="linksLoaded" :error="linksError" />
      <ProfileSelfLabelsEditor
        v-if="settings.features.profileSelfLabels"
        v-model="selfLabels"
        :loaded="selfLabelsLoaded"
        :error="selfLabelsError"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useFileDialog } from '@vueuse/core'
import { RichText } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import ProfileLinksEditor from '@/components/profile/ProfileLinksEditor.vue'
import ProfileSelfLabelsEditor from '@/components/profile/ProfileSelfLabelsEditor.vue'
import { useAgent } from '@/lib/agent'
import { prepareImage } from '@/lib/image'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { buildLinkRefs, deleteLinks, loadProfileLinks, planLinkSave, withProfileLinks, writeLinks } from '@/lib/profileLinks'
import type { EditableLink } from '@/lib/profileLinks'
import {
  buildAccountSelfLabels,
  MAX_SELF_LABELS,
  readAccountSelfLabels,
  sameAccountSelfLabels,
  SelfLabelsLimitError,
} from '@/lib/selfLabels'
import type { AccountSelfLabels } from '@/lib/selfLabels'
import { asError } from '@/types'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

const router = useRouter()
const { t } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()
const settings = useSettingsStore()

const loaded = ref(false)
const busy = ref(false)
const displayName = ref('')
const description = ref('')
const pronouns = ref('')
const avatarUrl = ref('')
const bannerUrl = ref('')
const avatarFile = ref<File | null>(null)
const bannerFile = ref<File | null>(null)
/** プロフィールのリンク (features.profileLinks)。読み込めたときだけ保存時に書き込む */
const links = ref<EditableLink[]>([])
const linksLoaded = ref(false)
const linksError = ref(false)
let originalLinkUris: string[] = []
/** アカウントの自己ラベル (features.profileSelfLabels)。読み込めて、変えたときだけ保存時に書き込む */
const selfLabels = ref<AccountSelfLabels>({ adult: null, graphic: false })
const selfLabelsLoaded = ref(false)
const selfLabelsError = ref(false)
let originalSelfLabels: AccountSelfLabels = { adult: null, graphic: false }

const graphemes = (v: string | null | undefined) => new RichText({ text: v ?? '' }).graphemeLength

const avatarDialog = useFileDialog({ accept: 'image/png,image/jpeg', multiple: false, reset: true })
const bannerDialog = useFileDialog({ accept: 'image/png,image/jpeg', multiple: false, reset: true })
const pickAvatar = () => avatarDialog.open()
const pickBanner = () => bannerDialog.open()
avatarDialog.onChange((files) => {
  if (files?.[0]) {
    if (avatarUrl.value.startsWith('blob:')) URL.revokeObjectURL(avatarUrl.value)
    avatarFile.value = files[0]
    avatarUrl.value = URL.createObjectURL(files[0])
  }
})
bannerDialog.onChange((files) => {
  if (files?.[0]) {
    if (bannerUrl.value.startsWith('blob:')) URL.revokeObjectURL(bannerUrl.value)
    bannerFile.value = files[0]
    bannerUrl.value = URL.createObjectURL(files[0])
  }
})

// 選択した画像のプレビュー用 Object URL を解放する
onBeforeUnmount(() => {
  if (avatarUrl.value.startsWith('blob:')) URL.revokeObjectURL(avatarUrl.value)
  if (bannerUrl.value.startsWith('blob:')) URL.revokeObjectURL(bannerUrl.value)
})

async function loadLinks() {
  const did = accounts.activeDid
  if (!settings.features.profileLinks || !did) return
  try {
    links.value = await loadProfileLinks(useAgent(), did)
    originalLinkUris = links.value.flatMap((l) => (l.uri ? [l.uri] : []))
    linksLoaded.value = true
  } catch {
    linksError.value = true
  }
}

async function loadSelfLabels() {
  const did = accounts.activeDid
  if (!settings.features.profileSelfLabels || !did) return
  try {
    const { data } = await useAgent().com.atproto.repo.getRecord({ repo: did, collection: 'app.bsky.actor.profile', rkey: 'self' })
    originalSelfLabels = readAccountSelfLabels((data.value as { labels?: unknown }).labels)
  } catch (e) {
    // プロフィールのレコードがまだない場合は、ラベルなしとして扱う
    if (asError(e).error !== 'RecordNotFound') {
      selfLabelsError.value = true
      return
    }
  }
  selfLabels.value = { ...originalSelfLabels }
  selfLabelsLoaded.value = true
}

onMounted(async () => {
  void loadLinks()
  void loadSelfLabels()
  try {
    const { data } = await useAgent().getProfile({ actor: accounts.activeDid ?? '' })
    displayName.value = data.displayName ?? ''
    description.value = data.description ?? ''
    pronouns.value = data.pronouns ?? ''
    avatarUrl.value = data.avatar ?? ''
    bannerUrl.value = data.banner ?? ''
    loaded.value = true
  } catch (e) {
    catchError(e)
  }
})

async function upload(file: File) {
  // app.bsky.actor.profile の avatar / banner は 1,000,000 bytes まで
  const { blob } = await prepareImage(file)
  const { data } = await useAgent().uploadBlob(blob, { encoding: blob.type })
  return data.blob
}

async function save() {
  if (graphemes(displayName.value) > 64 || graphemes(description.value) > 256 || graphemes(pronouns.value) > 20) return
  busy.value = true
  try {
    const avatar = avatarFile.value ? await upload(avatarFile.value) : undefined
    const banner = bannerFile.value ? await upload(bannerFile.value) : undefined
    const agent = useAgent()
    const did = agent.assertDid
    // リンクは先にレコードを作成・更新し、その strongRef をプロフィールの links に並べる
    const editLinks = settings.features.profileLinks && linksLoaded.value
    const plan = editLinks ? planLinkSave(links.value, originalLinkUris, new Date().toISOString(), did) : null
    const refs = plan ? buildLinkRefs(links.value, await writeLinks(agent, did, plan)) : null
    const labelChoice =
      settings.features.profileSelfLabels && selfLabelsLoaded.value && !sameAccountSelfLabels(selfLabels.value, originalSelfLabels)
        ? { ...selfLabels.value }
        : null
    // 既存レコードを基に更新する (バナーや固定投稿・リンクなど他のフィールドを消さない)
    await agent.upsertProfile((existing) => {
      const next = {
        ...(existing ?? {}),
        displayName: displayName.value.trim(),
        description: description.value.trim(),
        pronouns: pronouns.value.trim() || undefined,
        ...(avatar ? { avatar } : {}),
        ...(banner ? { banner } : {}),
      }
      // 自己ラベルは変えたときだけ書き換える (redocean が扱わない値は残す)
      if (labelChoice) {
        const labels = buildAccountSelfLabels(existing?.labels, labelChoice)
        if (labels) next.labels = labels
        else delete next.labels
      }
      return refs ? withProfileLinks(next, refs) : next
    })
    // プロフィールから外したリンクのレコードは、プロフィールの更新後に消す
    if (plan) await deleteLinks(agent, did, plan)
    // ヘッダー等のアカウント表示を更新する
    const { data } = await agent.getProfile({ actor: did })
    accounts.setProfile(did, data)
    toast.success(t('common.saved'))
    router.push({ name: 'profile' })
  } catch (e) {
    if (e instanceof SelfLabelsLimitError) toast.error(t('smallProfile.selfLabel.tooMany', { n: MAX_SELF_LABELS }))
    else catchError(e)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.edit-banner {
  aspect-ratio: 3 / 1;
  background: rgb(var(--v-theme-surface-variant)) center / cover no-repeat;
  border-radius: 8px;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 8px;
}
</style>
