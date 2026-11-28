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
import { useAgent } from '@/lib/agent'
import { prepareImage } from '@/lib/image'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

const router = useRouter()
const { t } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()

const loaded = ref(false)
const busy = ref(false)
const displayName = ref('')
const description = ref('')
const pronouns = ref('')
const avatarUrl = ref('')
const bannerUrl = ref('')
const avatarFile = ref<File | null>(null)
const bannerFile = ref<File | null>(null)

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

onMounted(async () => {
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
    // 既存レコードを基に更新する (バナーや固定投稿など他のフィールドを消さない)
    await useAgent().upsertProfile((existing) => ({
      ...(existing ?? {}),
      displayName: displayName.value.trim(),
      description: description.value.trim(),
      pronouns: pronouns.value.trim() || undefined,
      ...(avatar ? { avatar } : {}),
      ...(banner ? { banner } : {}),
    }))
    // ヘッダー等のアカウント表示を更新する
    const did = accounts.activeDid
    if (did) {
      const { data } = await useAgent().getProfile({ actor: did })
      accounts.setProfile(did, data)
    }
    toast.success(t('common.saved'))
    router.push({ name: 'profile' })
  } catch (e) {
    catchError(e)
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
