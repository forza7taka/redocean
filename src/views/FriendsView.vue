<template>
  <div class="page">
    <PageHeader :title="$t('spaces.friends.title')">
      <template v-if="settings.features.closeFriends && accounts.activeDid" #actions>
        <v-btn v-if="smAndUp" variant="text" prepend-icon="mdi-account-multiple-outline" :to="{ name: 'friendsMembers' }">
          {{ $t('spaces.friends.members') }}
        </v-btn>
        <v-btn
          v-else
          variant="text"
          icon="mdi-account-multiple-outline"
          :aria-label="$t('spaces.friends.members')"
          :to="{ name: 'friendsMembers' }"
        />
      </template>
    </PageHeader>

    <SpaceFeatureOff v-if="!settings.features.closeFriends" feature="closeFriends" />

    <template v-else>
      <div class="pa-4 pb-0">
        <SpaceNotice :error="error" />
        <v-alert type="info" variant="tonal" density="compact" class="mb-3">
          <p class="mb-1">{{ $t('spaces.friends.help') }}</p>
          <p class="mb-1">{{ $t('spaces.common.redoceanOnly') }}</p>
          <p class="mb-0">{{ $t('spaces.common.notEncrypted') }}</p>
        </v-alert>

        <section :aria-labelledby="`${uid}-compose`">
          <h2 :id="`${uid}-compose`" class="sr-only">{{ $t('spaces.friends.composeLabel') }}</h2>
          <SpaceComposer
            ref="composer"
            :label="$t('spaces.friends.composeLabel')"
            :button-label="$t('spaces.friends.post')"
            :busy="posting"
            @submit="post"
          />
          <p class="text-body-small text-medium-emphasis mt-1 mb-3">{{ $t('spaces.friends.textOnly') }}</p>
        </section>

        <v-alert v-for="r in revoked" :key="r.ref" type="warning" variant="tonal" density="compact" class="mb-2" role="status">
          {{ $t('spaces.friends.revoked', { handle: handleOf(r.authority) }) }}
          <template #append>
            <v-btn size="small" variant="text" :loading="leaving === r.ref" @click="forget(r)">{{ $t('spaces.common.forget') }}</v-btn>
          </template>
        </v-alert>
        <v-alert v-if="failed > 0" type="warning" variant="tonal" density="compact" class="mb-2" role="status">
          {{ $t('spaces.common.failed', { n: failed }) }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ $t('common.retry') }}</v-btn>
          </template>
        </v-alert>
      </div>

      <section :aria-labelledby="`${uid}-posts`">
        <h2 :id="`${uid}-posts`" class="sr-only">{{ $t('spaces.friends.postsTitle') }}</h2>
        <p v-if="loading && !posts.length" class="pa-4 text-medium-emphasis">{{ $t('common.loading') }}</p>
        <v-alert v-else-if="loadFailed" type="error" variant="tonal" density="compact" class="ma-4">
          {{ $t('common.loadFailed') }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ $t('common.retry') }}</v-btn>
          </template>
        </v-alert>
        <p v-else-if="!posts.length" class="pa-4 text-medium-emphasis">{{ $t('spaces.friends.empty') }}</p>
        <SpaceTextItem
          v-for="p in posts"
          :key="`${p.author}/${p.rkey}`"
          :author="p.author"
          :profile="profiles.get(p.author)"
          :text="p.text"
          :created-at="p.createdAt"
          :lang="p.langs?.[0]"
          :deletable="p.author === accounts.activeDid"
          :deleting="deleting === p.rkey"
          :delete-label="$t('spaces.friends.deletePost')"
          @delete="askDelete(p)"
        />
      </section>

      <section v-if="activeJoined.length" class="pa-4" :aria-labelledby="`${uid}-joined`">
        <h2 :id="`${uid}-joined`" class="section-title">{{ $t('spaces.friends.joinedTitle') }}</h2>
        <p class="text-body-small text-medium-emphasis">{{ $t('spaces.friends.leaveNote') }}</p>
        <ul class="friends__joined">
          <li v-for="j in activeJoined" :key="j.ref" class="friends__joined-item">
            <UserAvatar :profile="profiles.get(j.authority) ?? null" :size="32" />
            <span class="friends__joined-name text-truncate">{{ $t('spaces.friends.circleOf', { handle: handleOf(j.authority) }) }}</span>
            <v-btn
              icon="mdi-exit-run"
              size="small"
              variant="text"
              :loading="leaving === j.ref"
              :aria-label="$t('spaces.friends.leave', { handle: handleOf(j.authority) })"
              @click="askLeave(j)"
            />
          </li>
        </ul>
      </section>
    </template>

    <SpaceConfirmDialog
      v-model="deleteOpen"
      :title="$t('spaces.friends.deletePost')"
      :text="$t('spaces.friends.deleteConfirm')"
      :confirm-label="$t('spaces.common.delete')"
      @confirm="remove"
    />
    <SpaceConfirmDialog
      v-model="leaveOpen"
      :title="$t('spaces.friends.leaveTitle')"
      :text="$t('spaces.friends.leaveConfirm', { handle: leaveTarget ? handleOf(leaveTarget.authority) : '' })"
      :confirm-label="$t('spaces.common.leave')"
      @confirm="leaveTarget && forget(leaveTarget)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onUnmounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import SpaceFeatureOff from '@/components/space/SpaceFeatureOff.vue'
import SpaceComposer from '@/components/space/SpaceComposer.vue'
import SpaceTextItem from '@/components/space/SpaceTextItem.vue'
import SpaceConfirmDialog from '@/components/space/SpaceConfirmDialog.vue'
import { useAgent } from '@/lib/agent'
import { deleteCirclePost, loadCircleFeed, postToCircle } from '@/lib/circle'
import type { CirclePost } from '@/lib/circle'
import { CIRCLE_SPACE_TYPE } from '@/lib/space'
import { leaveSpace, listJoined } from '@/lib/spaceShare'
import type { JoinedSpace } from '@/lib/spaceShare'
import { createLoadGuard, newTid } from '@/lib/spaceContent'
import { useSpaceProfiles } from '@/lib/useSpaceProfiles'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

/** 親しい友だちだけの投稿 (#220): 自分の投稿と、参加した親しい友だちの投稿を新しい順に */
const { t } = useI18n()
const { smAndUp } = useDisplay()
const uid = useId()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const toast = useToast()
const { catchError } = useCatchError()
const { profiles, load: loadProfiles, reset: resetProfiles, handleOf } = useSpaceProfiles()
const composer = useTemplateRef<InstanceType<typeof SpaceComposer>>('composer')

const posts = ref<CirclePost[]>([])
const joined = ref<JoinedSpace[]>([])
const revoked = ref<JoinedSpace[]>([])
const failed = ref(0)
const loading = ref(false)
const loadFailed = ref(false)
const error = ref<unknown>(null)
const posting = ref(false)
const deleting = ref<string | null>(null)
const leaving = ref<string | null>(null)
const deleteOpen = ref(false)
const deleteTarget = ref<CirclePost | null>(null)
const leaveOpen = ref(false)
const leaveTarget = ref<JoinedSpace | null>(null)
const guard = createLoadGuard()
/** 読み込み中のものを打ち切る (アカウントの切り替え・画面を離れた・読み直したとき。#226) */
let controller: AbortController | null = null
function abortLoad() {
  controller?.abort()
  controller = null
}

const activeJoined = computed(() => joined.value.filter((j) => !revoked.value.some((r) => r.ref === j.ref)))

async function load() {
  const did = accounts.activeDid
  const token = guard.begin(did)
  // 前の読み込みは打ち切る (結果は guard でも捨てるが、問い合わせ自体を止める)
  abortLoad()
  if (!did || !settings.features.closeFriends) return
  const { signal } = (controller = new AbortController())
  loading.value = true
  loadFailed.value = false
  try {
    const agent = useAgent()
    const all = (await listJoined(agent, did, signal)).filter((j) => j.type === CIRCLE_SPACE_TYPE)
    if (!guard.isCurrent(token, accounts.activeDid)) return
    const feed = await loadCircleFeed(agent, did, all, signal)
    if (!guard.isCurrent(token, accounts.activeDid)) return
    joined.value = all
    posts.value = feed.posts
    revoked.value = feed.revoked
    failed.value = feed.failed
    error.value = null
    void loadProfiles([did, ...all.map((j) => j.authority), ...feed.posts.map((p) => p.author)])
  } catch (e) {
    // 打ち切った読み込みは、エラーとして出さない
    if (signal.aborted || !guard.isCurrent(token, accounts.activeDid)) return
    loadFailed.value = true
    error.value = e
  } finally {
    if (guard.isCurrent(token, accounts.activeDid)) loading.value = false
  }
}

// アカウントを切り替えたら、前のアカウントの一覧を消してから読み直す
watch(
  () => [accounts.activeDid, settings.features.closeFriends],
  () => {
    guard.invalidate()
    posts.value = []
    joined.value = []
    revoked.value = []
    failed.value = 0
    loading.value = false
    resetProfiles()
    void load()
  },
  { immediate: true },
)
let activatedOnce = false
onActivated(() => {
  if (activatedOnce) void load()
  activatedOnce = true
})
// 画面を離れたら、読み込みを打ち切る (戻ってきたら読み直す)
onDeactivated(() => {
  abortLoad()
  guard.invalidate()
  loading.value = false
})
onUnmounted(abortLoad)

/**
 * 失敗した送信の rkey (応答が失われて失敗に見えただけのとき、同じ本文を送り直しても 1 件になるように使い回す。
 * putRecord は同じ rkey なら上書きになる。レビューの指摘)
 */
let failedPost: { did: string; text: string; rkey: string } | null = null

async function post(text: string) {
  const did = accounts.activeDid
  if (!did || posting.value) return
  posting.value = true
  // 送信ごとに rkey を決める。直前に失敗した同じ本文の送り直しなら、その rkey を使う
  const rkey = failedPost && failedPost.did === did && failedPost.text === text ? failedPost.rkey : newTid()
  const agent = useAgent()
  try {
    const created = await postToCircle(agent, did, rkey, text, settings.prefsFor(did).postLangs.filter(Boolean).slice(0, 3))
    failedPost = null
    error.value = null
    if (accounts.activeDid !== did) return
    composer.value?.clear()
    posts.value = [created, ...posts.value.filter((p) => !(p.author === did && p.rkey === rkey))]
    void loadProfiles([did])
    toast.success(t('spaces.friends.posted'))
  } catch (e) {
    failedPost = { did, text, rkey }
    error.value = e
    catchError(e)
  } finally {
    posting.value = false
  }
}

function askDelete(p: CirclePost) {
  deleteTarget.value = p
  deleteOpen.value = true
}

async function remove() {
  const p = deleteTarget.value
  const did = accounts.activeDid
  if (!p || !did || p.author !== did || deleting.value) return
  deleting.value = p.rkey
  try {
    await deleteCirclePost(useAgent(), did, p.rkey)
    if (accounts.activeDid !== did) return
    posts.value = posts.value.filter((x) => !(x.author === did && x.rkey === p.rkey))
    toast.success(t('spaces.common.deleted'))
  } catch (e) {
    error.value = e
    catchError(e)
  } finally {
    deleting.value = null
  }
}

function askLeave(j: JoinedSpace) {
  leaveTarget.value = j
  leaveOpen.value = true
}

/** 参加の記録を消す (外された・消された親しい友だち、または自分から抜ける) */
async function forget(j: JoinedSpace) {
  const did = accounts.activeDid
  if (!did || leaving.value) return
  leaving.value = j.ref
  try {
    await leaveSpace(useAgent(), did, j.ref)
    if (accounts.activeDid !== did) return
    joined.value = joined.value.filter((x) => x.ref !== j.ref)
    revoked.value = revoked.value.filter((x) => x.ref !== j.ref)
    posts.value = posts.value.filter((p) => p.author !== j.authority)
    toast.success(t('spaces.common.forgotten'))
  } catch (e) {
    error.value = e
    catchError(e)
  } finally {
    leaving.value = null
  }
}
</script>

<style scoped>
.friends__joined {
  list-style: none;
  padding: 0;
  margin: 0;
}

.friends__joined-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
}

.friends__joined-name {
  flex: 1;
  min-width: 0;
}
</style>
