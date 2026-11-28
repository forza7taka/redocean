<template>
  <div class="page">
    <PageHeader :title="profile ? profile.displayName || profile.handle : ''" />
    <div v-if="!profile && !error" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
    </div>
    <v-alert v-else-if="error" type="warning" variant="tonal" class="ma-4">{{ error }}</v-alert>
    <template v-else-if="profile">
      <section class="profile" :aria-label="$t('profile.title')">
        <div class="profile__banner" :class="{ 'profile__banner--blur': bannerUi.blur }">
          <img v-if="profile.banner" :src="profile.banner" alt="" />
        </div>
        <div class="profile__head">
          <UserAvatar :profile="profile" :size="88" :link="false" class="profile__avatar" />
          <div class="profile__buttons">
            <template v-if="isMe">
              <v-btn variant="outlined" prepend-icon="mdi-pencil" :to="{ name: 'profileEdit' }">{{ $t('profile.edit') }}</v-btn>
            </template>
            <template v-else>
              <v-btn
                v-if="!profile.viewer?.blocking && !profile.viewer?.blockedBy"
                :variant="profile.viewer?.following ? 'outlined' : 'flat'"
                color="primary"
                :prepend-icon="profile.viewer?.following ? 'mdi-account-check' : 'mdi-account-plus'"
                @click="onFollow"
              >
                {{ profile.viewer?.following ? $t('profile.unfollow') : $t('profile.follow') }}
              </v-btn>
              <v-menu>
                <template #activator="{ props: menuProps }">
                  <v-btn v-bind="menuProps" icon="mdi-dots-horizontal" variant="outlined" :aria-label="$t('post.more')" />
                </template>
                <v-list density="compact">
                  <v-list-item prepend-icon="mdi-link-variant" :title="$t('post.copyLink')" @click="copyLink" />
                  <v-list-item
                    :prepend-icon="profile.viewer?.muted ? 'mdi-volume-high' : 'mdi-volume-off'"
                    :title="profile.viewer?.muted ? $t('profile.unmute') : $t('profile.mute')"
                    @click="onMute"
                  />
                  <v-list-item
                    :prepend-icon="profile.viewer?.blocking ? 'mdi-account-lock-open' : 'mdi-account-cancel'"
                    :title="profile.viewer?.blocking ? $t('profile.unblock') : $t('profile.block')"
                    @click="confirmBlock = true"
                  />
                  <v-list-item
                    prepend-icon="mdi-flag-outline"
                    :title="$t('profile.report')"
                    :to="{ name: 'reportUser', params: { handle: profile.did } }"
                  />
                </v-list>
              </v-menu>
            </template>
          </div>
        </div>
        <div class="profile__info">
          <h2 class="profile__name">{{ profile.displayName || profile.handle }}</h2>
          <div class="profile__handle">
            @{{ profile.handle }}
            <v-chip v-if="profile.viewer?.followedBy" size="x-small" class="ml-2">{{ $t('profile.followsYou') }}</v-chip>
          </div>
          <div v-if="labelChips.length" class="d-flex flex-wrap ga-1 mt-2">
            <v-chip v-for="c in labelChips" :key="c" size="x-small" variant="outlined" prepend-icon="mdi-information-outline">{{
              c
            }}</v-chip>
          </div>
          <ul class="profile__stats">
            <li>
              <router-link :to="{ name: 'followers', params: { handle: profile.handle } }"
                ><strong>{{ formatCount(profile.followersCount, locale) }}</strong> {{ $t('profile.followers') }}</router-link
              >
            </li>
            <li>
              <router-link :to="{ name: 'follows', params: { handle: profile.handle } }"
                ><strong>{{ formatCount(profile.followsCount, locale) }}</strong> {{ $t('profile.following') }}</router-link
              >
            </li>
            <li>
              <strong>{{ formatCount(profile.postsCount, locale) }}</strong> {{ $t('profile.posts') }}
            </li>
          </ul>
          <RichTextView v-if="profile.description" :text="description.text" :facets="description.facets" class="mt-2" />
          <div v-if="isMe" class="profile__links">
            <router-link :to="{ name: 'mutes' }">{{ $t('nav.mutes') }}</router-link>
            <router-link :to="{ name: 'blocks' }">{{ $t('nav.blocks') }}</router-link>
          </div>
        </div>
      </section>

      <v-alert v-if="profile.viewer?.blocking || profile.viewer?.blockedBy" type="info" variant="tonal" class="ma-4">
        {{ profile.viewer?.blocking ? $t('profile.youBlocked') : $t('profile.blockedYou') }}
      </v-alert>
      <template v-else>
        <v-tabs v-model="tab" show-arrows class="profile__tabs" :aria-label="$t('profile.tabsLabel')">
          <v-tab value="posts">{{ $t('profile.tabs.posts') }}</v-tab>
          <v-tab value="replies">{{ $t('profile.tabs.replies') }}</v-tab>
          <v-tab value="media">{{ $t('profile.tabs.media') }}</v-tab>
          <v-tab value="videos">{{ $t('profile.tabs.videos') }}</v-tab>
          <v-tab v-if="isMe" value="likes">{{ $t('profile.tabs.likes') }}</v-tab>
        </v-tabs>
        <FeedList
          :key="tab"
          :items="items"
          :loading="loading"
          :done="done"
          :error="feedError"
          @load="loadMore"
          @deleted="(uri) => remove((i) => i.post.uri === uri)"
        />
      </template>
    </template>

    <v-dialog v-model="confirmBlock" max-width="420">
      <v-card
        v-if="profile"
        :title="profile.viewer?.blocking ? $t('profile.unblock') : $t('profile.block')"
        :text="profile.viewer?.blocking ? $t('profile.unblockConfirm') : $t('profile.blockConfirm')"
      >
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmBlock = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" @click="doBlock">{{ $t('common.ok') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@vueuse/core'
import { RichText } from '@atproto/api'
import type { AppBskyFeedGetAuthorFeed } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import RichTextView from '@/components/post/RichTextView.vue'
import FeedList from '@/components/post/FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { toggleFollow, toggleMute, toggleBlock } from '@/lib/actions'
import { profileModeration, uiOf, causeLabels } from '@/lib/moderation'
import { formatCount } from '@/lib/format'
import { bskyAppUrl, paramString } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'
import type { FeedViewPost, ProfileViewDetailed } from '@/types'

type Tab = 'posts' | 'replies' | 'media' | 'videos' | 'likes'

const route = useRoute()
const { t, locale } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()
const { copy } = useClipboard({ legacy: true })

// KeepAlive でプロフィールごとにインスタンスが分かれるため、対象は生成時に一度だけ読む
const actor = paramString(route.params.handle) || accounts.activeDid || ''
const profile = ref<ProfileViewDetailed | null>(null)
const error = ref('')
const tab = ref<Tab>('posts')
const confirmBlock = ref(false)

const isMe = computed(() => profile.value?.did === accounts.activeDid)
const decision = computed(() => profileModeration(profile.value))
const bannerUi = computed(() => uiOf(decision.value, 'banner'))
const labelChips = computed(() => causeLabels(uiOf(decision.value, 'profileView'), t, locale.value))

// プロフィール文には facets が無いため、リンク・メンション・タグをクライアント側で検出する
// (メンションは DID 未解決のため did にハンドルが入り、プロフィール画面へはハンドルで遷移する)
const description = computed(() => {
  const rt = new RichText({ text: profile.value?.description ?? '' })
  rt.detectFacetsWithoutResolution()
  return { text: rt.text, facets: rt.facets }
})

const FILTERS: Record<Exclude<Tab, 'likes'>, AppBskyFeedGetAuthorFeed.QueryParams['filter']> = {
  posts: 'posts_and_author_threads',
  replies: 'posts_with_replies',
  media: 'posts_with_media',
  videos: 'posts_with_video',
}

const {
  items,
  loading,
  done,
  error: feedError,
  loadMore,
  reset,
  remove,
} = useFeed<FeedViewPost>(async (cursor): Promise<FeedPage<FeedViewPost>> => {
  const agent = useAgent()
  const did = profile.value?.did
  if (!did) return { items: [] }
  if (tab.value === 'likes') {
    const { data } = await agent.app.bsky.feed.getActorLikes({ actor: did, cursor, limit: 30 })
    return { items: data.feed, cursor: data.cursor }
  }
  const { data } = await agent.getAuthorFeed({
    actor: did,
    filter: FILTERS[tab.value],
    includePins: tab.value === 'posts',
    cursor,
    limit: 30,
  })
  return { items: data.feed, cursor: data.cursor }
})

async function load() {
  error.value = ''
  try {
    const { data } = await useAgent().getProfile({ actor })
    profile.value = data
    if (data.did === accounts.activeDid) accounts.setProfile(data.did, data)
    if (!data.viewer?.blocking && !data.viewer?.blockedBy) reset()
  } catch (e) {
    error.value = asError(e).message ?? String(e)
  }
}

async function run(fn: () => Promise<unknown>) {
  try {
    await fn()
  } catch (e) {
    catchError(e)
  }
}

function onFollow() {
  const target = profile.value
  if (target) run(() => toggleFollow(target))
}

function onMute() {
  const target = profile.value
  if (target) run(() => toggleMute(target))
}

async function doBlock() {
  confirmBlock.value = false
  const target = profile.value
  if (!target) return
  await run(async () => {
    await toggleBlock(target)
    await load()
  })
}

async function copyLink() {
  if (!profile.value) return
  await copy(bskyAppUrl(`at://${profile.value.did}`, profile.value.handle))
  toast.success(t('common.copied'))
}

watch(tab, () => profile.value && reset())
onMounted(load)
// KeepAlive から戻ったとき (プロフィール編集後など) はプロフィール欄だけ取り直す
let activatedOnce = false
onActivated(async () => {
  if (!activatedOnce) {
    activatedOnce = true
    return
  }
  if (!profile.value) return
  try {
    const { data } = await useAgent().getProfile({ actor })
    profile.value = data
  } catch {
    // 再取得に失敗しても表示中の内容はそのまま
  }
})
</script>

<style scoped>
.profile__banner {
  aspect-ratio: 3 / 1;
  background: rgb(var(--v-theme-surface-variant));
  overflow: hidden;
}

.profile__banner img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.profile__banner--blur img {
  filter: blur(16px);
}

.profile__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  padding: 0 16px;
  margin-top: -44px;
}

.profile__avatar :deep(.v-avatar) {
  border: 3px solid rgb(var(--v-theme-surface));
}

.profile__buttons {
  display: flex;
  gap: 8px;
}

.profile__info {
  padding: 8px 16px 16px;
}

.profile__name {
  font-size: 1.5rem;
  line-height: 1.4;
  margin: 0;
}

.profile__handle {
  opacity: 0.8;
}

.profile__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
}

.profile__stats a {
  color: inherit;
  text-decoration: none;
}

.profile__stats a:hover {
  text-decoration: underline;
}

.profile__links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 8px;
}

.profile__tabs {
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}
</style>
