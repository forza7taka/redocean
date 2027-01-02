<template>
  <div class="page page--narrow">
    <PageHeader :title="$t(titleKey)" />
    <div v-if="subjectPost" class="report__subject"><PostItem :post="subjectPost" /></div>
    <div v-else-if="subjectProfile" class="report__subject"><ActorItem :actor="subjectProfile" /></div>
    <blockquote v-if="messageText" class="report__message mx-4 mt-4 pa-3">{{ messageText }}</blockquote>
    <v-form class="pa-4" @submit.prevent="submit">
      <v-radio-group v-model="reason" :label="$t('report.reason')">
        <v-radio v-for="r in reasons" :key="r" :value="r">
          <template #label>
            <div>
              <strong>{{ $t(`report.reasons.${short(r)}.title`) }}</strong>
              <div class="text-body-small text-medium-emphasis">{{ $t(`report.reasons.${short(r)}.description`) }}</div>
            </div>
          </template>
        </v-radio>
      </v-radio-group>
      <v-textarea v-model="details" :label="$t('report.details')" variant="outlined" maxlength="2000" counter="2000" rows="3" auto-grow />
      <v-btn type="submit" color="error" variant="flat" :disabled="!reason || !subject" :loading="busy">{{ $t('report.submit') }}</v-btn>
    </v-form>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import PostItem from '@/components/post/PostItem.vue'
import { useAgent } from '@/lib/agent'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { paramString } from '@/lib/uri'
import type { PostView, ProfileViewDetailed } from '@/types'

// com.atproto.moderation.defs#reasonType
const REASONS = [
  'com.atproto.moderation.defs#reasonSpam',
  'com.atproto.moderation.defs#reasonMisleading',
  'com.atproto.moderation.defs#reasonSexual',
  'com.atproto.moderation.defs#reasonRude',
  'com.atproto.moderation.defs#reasonViolation',
  'com.atproto.moderation.defs#reasonOther',
]

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { catchError } = useCatchError()
const toast = useToast()
const isPost = route.name === 'reportPost'
const isMessage = route.name === 'reportMessage'
const titleKey = isPost ? 'report.titlePost' : isMessage ? 'report.titleMessage' : 'report.titleUser'
// メッセージの本文は URL に入れず、画面の移動と一緒に受け取る (直接開いたときは出ない)
const messageText = isMessage && typeof history.state?.messageText === 'string' ? history.state.messageText : ''
const reasons = REASONS
const reason = ref<string | null>(null)
const details = ref('')
const busy = ref(false)
const subjectPost = ref<PostView | null>(null)
const subjectProfile = ref<ProfileViewDetailed | null>(null)

const short = (r: string) => r.split('#reason')[1].toLowerCase()

onMounted(async () => {
  try {
    const agent = useAgent()
    if (isPost) {
      const { data } = await agent.getPosts({ uris: [paramString(route.params.uri)] })
      subjectPost.value = data.posts[0] ?? null
    } else {
      const { data } = await agent.getProfile({ actor: paramString(isMessage ? route.params.did : route.params.handle) })
      subjectProfile.value = data
    }
  } catch (e) {
    catchError(e)
  }
})

const messageRef = isMessage
  ? {
      $type: 'chat.bsky.convo.defs#messageRef' as const,
      did: paramString(route.params.did),
      convoId: paramString(route.params.convoId),
      messageId: paramString(route.params.messageId),
    }
  : null

/** 通報の対象。メッセージは、送った人のプロフィールを取得できなくても通報できる */
const subject = computed(() => {
  if (messageRef) return messageRef
  if (subjectPost.value) return { $type: 'com.atproto.repo.strongRef' as const, uri: subjectPost.value.uri, cid: subjectPost.value.cid }
  if (subjectProfile.value) return { $type: 'com.atproto.admin.defs#repoRef' as const, did: subjectProfile.value.did }
  return null
})

async function submit() {
  if (!reason.value || !subject.value || busy.value) return
  busy.value = true
  try {
    await useAgent().com.atproto.moderation.createReport({
      reasonType: reason.value,
      reason: details.value.trim() || undefined,
      subject: subject.value,
    })
  } catch (e) {
    catchError(e)
    busy.value = false
    return
  }
  // 送れたあとは、画面が替わるまでにもう一度押されても送らないよう、busy を戻さない
  toast.success(t('report.sent'))
  if (history.state?.back) router.back()
  else void router.replace({ name: 'home' })
}
</script>

<style scoped>
.report__subject {
  pointer-events: none;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.report__message {
  max-height: 40vh;
  overflow-y: auto;
  border-left: 4px solid rgb(var(--v-border-color), 0.4);
  background: rgb(var(--v-theme-on-surface), 0.04);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
