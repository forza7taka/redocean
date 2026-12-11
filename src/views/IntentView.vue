<template>
  <div class="page">
    <PageHeader :title="isCompose ? $t('compose.title.post') : $t('feedsPlus.intentFollowTitle')" />
    <div class="intent pa-4">
      <p v-if="!settings.features.intentLinks" class="intent__message">{{ $t('feedsPlus.intentDisabled') }}</p>
      <div v-else-if="isCompose" class="d-flex justify-center pa-4">
        <v-progress-circular indeterminate :aria-label="checkingQuote ? $t('feedsPlus.intentQuoteLoading') : $t('common.loading')" />
      </div>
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
      <div v-if="!settings.features.intentLinks || (!isCompose && (!actor || (!loading && !profile)))" class="intent__actions">
        <v-btn variant="outlined" :to="{ name: 'home' }">{{ $t('feedsPlus.toHome') }}</v-btn>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import { toggleFollow } from '@/lib/actions'
import { composeIntentQuoteUri, composeIntentText, followIntentActor, intentQuoteProblem } from '@/lib/intent'
import type { IntentQuoteProblem } from '@/lib/intent'
import { profileRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { PostView, ProfileViewDetailed } from '@/types'

/**
 * 外部サイトから開くリンク。
 * - /intent/follow?handle=… : 相手のプロフィールを表示し、確認してからフォローする (自動ではフォローしない)
 * - /intent/compose?text=… : 本文を入れた投稿画面へ移る
 * - /intent/compose?at-uri=at://… : その投稿を確かめてから、引用の投稿画面へ移る (#243)。
 *   読めない・引用が禁止・どちらかがブロックしているときは、引用を外して理由を知らせる (公式アプリと同じ)
 */
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const settings = useSettingsStore()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()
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

const quoteMessages: Record<IntentQuoteProblem | 'failed', string> = {
  notFound: 'feedsPlus.intentQuoteNotFound',
  quoteDisabled: 'feedsPlus.intentQuoteDisabled',
  blocked: 'feedsPlus.intentQuoteBlocked',
  failed: 'feedsPlus.intentQuoteFailed',
}
/** 引用する投稿の確認を待つ上限 (これを過ぎたら読み込めなかったものとして引用を外す) */
const QUOTE_CHECK_TIMEOUT_MS = 15000
/** 引用する投稿を確かめている間 (画面の文言に使う) */
const checkingQuote = ref(false)
/** この画面が外れたか (確認の結果で、別の画面やアカウントの画面を上書きしないため) */
let unmounted = false
onBeforeUnmount(() => {
  unmounted = true
})

/** 投稿画面へ移る。引用する投稿があれば、引用できるか確かめてから引用の投稿画面へ */
async function openComposer() {
  const text = composeIntentText(route.query) || undefined
  const quoteUri = composeIntentQuoteUri(route.query)
  if (!quoteUri) {
    router.replace({ name: 'post', query: { text } })
    return
  }
  const startPath = route.fullPath
  const startDid = accounts.activeDid
  checkingQuote.value = true
  let post: PostView | null = null
  let failed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), QUOTE_CHECK_TIMEOUT_MS)
    })
    const { data } = await Promise.race([useAgent().getPosts({ uris: [quoteUri] }), timeout])
    post = data.posts.find((p) => p.uri === quoteUri) ?? null
  } catch {
    // 通信の失敗・混雑・時間切れは「見つからない」と区別して知らせる
    failed = true
  } finally {
    clearTimeout(timer)
    checkingQuote.value = false
  }
  // 確かめている間に画面を離れた・別のリンクを開いた・アカウントを切り替えたときは何もしない
  if (unmounted || router.currentRoute.value.fullPath !== startPath || accounts.activeDid !== startDid) return
  const problem = failed ? 'failed' : intentQuoteProblem(post)
  if (problem || !post) {
    toast.error(t(quoteMessages[problem ?? 'notFound']))
    router.replace({ name: 'post', query: { text } })
    return
  }
  router.replace({ name: 'quote', params: { uri: post.uri }, query: { text } })
}

onMounted(async () => {
  if (!settings.features.intentLinks) return
  if (isCompose) {
    await openComposer()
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
