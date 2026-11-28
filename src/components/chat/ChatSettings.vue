<template>
  <div class="chat-settings">
    <h3 class="subsection-title">{{ $t('chat.settingsTitle') }}</h3>
    <p v-if="error" class="text-medium-emphasis">{{ error }}</p>
    <template v-else>
      <v-select
        v-model="allowIncoming"
        :items="OPTIONS.map((v) => ({ value: v, title: $t(`chat.allow.${v}`) }))"
        :label="$t('chat.allowIncoming')"
        :loading="loading"
        :disabled="loading || saving"
        @update:model-value="save"
      />
      <v-select
        v-model="allowGroupInvites"
        :items="OPTIONS.map((v) => ({ value: v, title: $t(`chat.allow.${v}`) }))"
        :label="$t('chat.allowGroupInvites')"
        :loading="loading"
        :disabled="loading || saving"
        @update:model-value="save"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAgent } from '@/lib/agent'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'

type Allow = 'all' | 'following' | 'none'
const OPTIONS: Allow[] = ['all', 'following', 'none']
const COLLECTION = 'chat.bsky.actor.declaration'

const { t } = useI18n()
const { catchError } = useCatchError()
const toast = useToast()
// 未設定の場合の既定値は Bluesky と同じ「フォロー中のユーザーのみ」
const allowIncoming = ref<Allow>('following')
const allowGroupInvites = ref<Allow>('following')
const loading = ref(true)
const saving = ref(false)
const error = ref('')

// DM の受信設定は自分のリポジトリの chat.bsky.actor.declaration/self レコードに保存される
onMounted(async () => {
  const agent = useAgent()
  try {
    const { data } = await agent.com.atproto.repo.getRecord({ repo: agent.session!.did, collection: COLLECTION, rkey: 'self' })
    const value = data.value as { allowIncoming?: Allow; allowGroupInvites?: Allow }
    if (value.allowIncoming) allowIncoming.value = value.allowIncoming
    if (value.allowGroupInvites) allowGroupInvites.value = value.allowGroupInvites
  } catch (e) {
    // レコードがまだない場合は既定値のまま
    if (asError(e).error !== 'RecordNotFound' && asError(e).status !== 400) error.value = asError(e).message ?? String(e)
  } finally {
    loading.value = false
  }
})

async function save() {
  saving.value = true
  try {
    const agent = useAgent()
    await agent.com.atproto.repo.putRecord({
      repo: agent.session!.did,
      collection: COLLECTION,
      rkey: 'self',
      record: { $type: COLLECTION, allowIncoming: allowIncoming.value, allowGroupInvites: allowGroupInvites.value },
    })
    toast.success(t('common.saved'))
  } catch (e) {
    catchError(e)
  } finally {
    saving.value = false
  }
}
</script>
