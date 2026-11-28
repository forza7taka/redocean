<template>
  <div class="page page--narrow">
    <PageHeader :title="isPost ? $t('report.titlePost') : $t('report.titleUser')" />
    <div v-if="subjectPost" class="report__subject"><PostItem :post="subjectPost" /></div>
    <div v-else-if="subjectProfile" class="report__subject"><ActorItem :actor="subjectProfile" /></div>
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
      <v-btn type="submit" color="error" variant="flat" :disabled="!reason || !(subjectPost || subjectProfile)" :loading="busy">{{ $t('report.submit') }}</v-btn>
    </v-form>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import PostItem from '@/components/post/PostItem.vue'
import { useAgent } from '@/lib/agent'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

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
const reasons = REASONS
const reason = ref(null)
const details = ref('')
const busy = ref(false)
const subjectPost = ref(null)
const subjectProfile = ref(null)

const short = (r) => r.split('#reason')[1].toLowerCase()

onMounted(async () => {
  try {
    const agent = useAgent()
    if (isPost) {
      const { data } = await agent.getPosts({ uris: [route.params.uri] })
      subjectPost.value = data.posts[0] ?? null
    } else {
      const { data } = await agent.getProfile({ actor: route.params.handle })
      subjectProfile.value = data
    }
  } catch (e) {
    catchError(e)
  }
})

async function submit() {
  busy.value = true
  try {
    const subject = isPost
      ? { $type: 'com.atproto.repo.strongRef', uri: subjectPost.value.uri, cid: subjectPost.value.cid }
      : { $type: 'com.atproto.admin.defs#repoRef', did: subjectProfile.value.did }
    await useAgent().com.atproto.moderation.createReport({
      reasonType: reason.value,
      reason: details.value.trim() || undefined,
      subject,
    })
    toast.success(t('report.sent'))
    router.back()
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.report__subject {
  pointer-events: none;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
