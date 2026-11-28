<template>
  <div class="page">
    <PageHeader :title="isCompose ? $t('compose.title.post') : $t('feedsPlus.intentFollowTitle')" />
    <div class="intent pa-4">
      <p v-if="!settings.features.intentLinks" class="intent__message">{{ $t('feedsPlus.intentDisabled') }}</p>
      <p v-else-if="!actor" class="intent__message">{{ $t('feedsPlus.intentInvalid') }}</p>
      <div v-else-if="loading" class="d-flex justify-center pa-4">
        <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
      </div>
      <p v-else-if="!profile" class="intent__message">{{ $t('feedsPlus.intentNotFound') }}</p>
      <template v-else>
        <div class="intent__profile">
          <UserAvatar :profile="profile" :size="56" />
          <div class="intent__names">
            <span class="font-weight-bold d-block intent__wrap">{{ profile.displayName || profile.handle }}</span>
            <span class="text-medium-emphasis d-block intent__wrap">{{ '@' + profile.handle }}</span>
          </div>
        </div>
        <p v-if="profile.description" class="intent__desc">{{ profile.description }}</p>
        <p class="intent__message" role="status">{{ statusText }}</p>
        <div class="intent__actions">
          <v-btn variant="outlined" :to="profileRoute(profile.handle)">{{ $t('feedsPlus.viewProfile') }}</v-btn>
          <v-btn v-if="canFollow" color="primary" variant="flat" prepend-icon="mdi-account-plus" :loading="following" @click="follow">
            {{ $t('feedsPlus.intentFollow') }}
          </v-btn>
        </div>
      </template>
      <div v-if="!settings.features.intentLinks || !actor || (!loading && !profile)" class="intent__actions">
        <v-btn variant="outlined" :to="{ name: 'home' }">{{ $t('feedsPlus.toHome') }}</v-btn>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import { toggleFollow } from '@/lib/actions'
import { composeIntentText, followIntentActor } from '@/lib/intent'
import { profileRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import type { ProfileViewDetailed } from '@/types'

/**
 * 外部サイトから開くリンク。
 * - /intent/follow?handle=… : 相手のプロフィールを表示し、確認してからフォローする (自動ではフォローしない)
 * - /intent/compose?text=… : 本文を入れた投稿画面へ移る
 */
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const settings = useSettingsStore()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const isCompose = route.meta.intent === 'compose'
// KeepAlive のため、クエリは生成時に一度だけ読む
const actor = isCompose ? null : followIntentActor(route.query)
const profile = ref<ProfileViewDetailed | null>(null)
const loading = ref(false)
const following = ref(false)

const isMe = computed(() => profile.value?.did === accounts.activeDid)
const blocked = computed(() => Boolean(profile.value?.viewer?.blocking || profile.value?.viewer?.blockedBy))
const canFollow = computed(() => Boolean(profile.value && !isMe.value && !blocked.value && !profile.value.viewer?.following))
const statusText = computed(() => {
  if (isMe.value) return t('feedsPlus.intentIsMe')
  if (blocked.value) return t('feedsPlus.intentBlocked')
  if (profile.value?.viewer?.following) return t('feedsPlus.intentAlreadyFollowing')
  return t('feedsPlus.intentFollowQuestion')
})

async function follow() {
  if (!profile.value || !canFollow.value) return
  following.value = true
  try {
    await toggleFollow(profile.value)
  } catch (e) {
    catchError(e)
  } finally {
    following.value = false
  }
}

onMounted(async () => {
  if (!settings.features.intentLinks) return
  if (isCompose) {
    router.replace({ name: 'post', query: { text: composeIntentText(route.query) || undefined } })
    return
  }
  if (!actor) return
  loading.value = true
  try {
    const { data } = await useAgent().getProfile({ actor })
    profile.value = data
  } catch {
    profile.value = null
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.intent {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.intent__profile {
  display: flex;
  align-items: center;
  gap: 12px;
}

.intent__names {
  min-width: 0;
}

.intent__wrap,
.intent__desc {
  overflow-wrap: anywhere;
}

.intent__desc {
  margin: 0;
  white-space: pre-line;
}

.intent__message {
  margin: 0;
  font-weight: 700;
}

.intent__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
