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
              <v-btn
                v-if="canMessage"
                icon="mdi-message-outline"
                variant="outlined"
                :loading="openingChat"
                :aria-label="$t('chat.messageUser')"
                @click="openChat"
              />
              <v-menu v-if="canSubscribe && settings.features.activitySubscription" :close-on-content-click="false">
                <template #activator="{ props: menuProps }">
                  <v-btn
                    v-bind="menuProps"
                    :icon="subscribed ? 'mdi-bell-ring' : 'mdi-bell-plus-outline'"
                    :variant="subscribed ? 'flat' : 'outlined'"
                    :color="subscribed ? 'primary' : undefined"
                    :aria-label="$t('profile.subscribe')"
                  />
                </template>
                <v-card min-width="260" :title="$t('profile.subscribe')" :subtitle="$t('profile.subscribeHelp')">
                  <v-card-text>
                    <v-checkbox
                      v-model="subscription.post"
                      :label="$t('profile.subscribePosts')"
                      hide-details
                      density="compact"
                      @update:model-value="saveSubscription"
                    />
                    <v-checkbox
                      v-model="subscription.reply"
                      :label="$t('profile.subscribeReplies')"
                      :disabled="!subscription.post"
                      hide-details
                      density="compact"
                      @update:model-value="saveSubscription"
                    />
                  </v-card-text>
                </v-card>
              </v-menu>
              <v-menu>
                <template #activator="{ props: menuProps }">
                  <v-btn v-bind="menuProps" icon="mdi-dots-horizontal" variant="outlined" :aria-label="$t('post.more')" />
                </template>
                <v-list density="compact">
                  <v-list-item prepend-icon="mdi-link-variant" :title="$t('post.copyLink')" @click="copyLink" />
                  <v-list-item
                    v-if="settings.features.lists"
                    prepend-icon="mdi-playlist-plus"
                    :title="$t('lists.addToList')"
                    @click="addingToList = true"
                  />
                  <v-list-item
                    v-if="settings.features.profileNotes"
                    prepend-icon="mdi-note-edit-outline"
                    :title="note ? $t('displayPlus.notes.edit') : $t('displayPlus.notes.add')"
                    @click="openNote"
                  />
                  <v-list-item
                    :prepend-icon="profile.viewer?.muted ? 'mdi-volume-high' : 'mdi-volume-off'"
                    :title="profile.viewer?.muted ? $t('profile.unmute') : $t('profile.mute')"
                    :subtitle="muteExpiryText"
                    @click="onMute"
                  />
                  <v-list-item
                    v-if="settings.features.softMute"
                    :prepend-icon="softMuted ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
                    :title="softMuted ? $t('moderationPlus.softUnmute') : $t('moderationPlus.softMute')"
                    @click="onSoftMute"
                  />
                  <v-list-item
                    v-if="settings.features.repostFilter"
                    :prepend-icon="repostsHidden ? 'mdi-repeat' : 'mdi-repeat-off'"
                    :title="repostsHidden ? $t('repostFilter.showBy') : $t('repostFilter.hideBy')"
                    @click="onHideReposts"
                  />
                  <v-list-item
                    :prepend-icon="profile.viewer?.blocking ? 'mdi-account-lock-open' : 'mdi-account-cancel'"
                    :title="profile.viewer?.blocking ? $t('profile.unblock') : $t('profile.block')"
                    :subtitle="blockExpiryText"
                    @click="onBlock"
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
          <h2 class="profile__name">
            {{ profile.displayName || profile.handle }}
            <VerifiedBadge :verification="profile.verification" :size="20" />
          </h2>
          <div class="profile__handle">
            @{{ profile.handle }}
            <span v-if="profile.pronouns" class="profile__pronouns">{{ profile.pronouns }}</span>
            <v-chip v-if="profile.viewer?.followedBy" size="x-small" class="ml-2">{{ $t('profile.followsYou') }}</v-chip>
          </div>
          <a v-if="liveUrl" :href="liveUrl" target="_blank" rel="noopener noreferrer" class="profile__live">
            <v-chip color="error" variant="flat" size="small" prepend-icon="mdi-broadcast">{{ $t('profile.live') }}</v-chip>
            <span v-if="liveTitle" class="profile__live-title">{{ liveTitle }}</span>
          </a>
          <v-chip v-else-if="isLive" color="error" variant="flat" size="small" prepend-icon="mdi-broadcast" class="mt-2">{{
            $t('profile.live')
          }}</v-chip>
          <div v-if="labelChips.length" class="d-flex flex-wrap ga-1 mt-2">
            <v-chip v-for="c in labelChips" :key="c" size="x-small" variant="outlined" prepend-icon="mdi-information-outline">{{
              c
            }}</v-chip>
          </div>
          <!-- 自分用メモ (#52。自分だけに表示) -->
          <section v-if="note" class="profile__note" :aria-labelledby="`${uid}-note`">
            <div class="profile__note-head">
              <h3 :id="`${uid}-note`" class="profile__note-title">
                <v-icon icon="mdi-note-text-outline" size="16" /> {{ $t('displayPlus.notes.title') }}
              </h3>
              <v-btn icon="mdi-pencil" size="x-small" variant="text" :aria-label="$t('displayPlus.notes.edit')" @click="openNote" />
            </div>
            <p class="profile__note-text">{{ note }}</p>
          </section>
          <p v-if="joinedText" class="profile__joined">
            <v-icon icon="mdi-calendar-month-outline" size="16" />
            <time :datetime="profile.createdAt">{{ joinedText }}</time>
          </p>
          <ul class="profile__stats">
            <li>
              <router-link :to="{ name: 'followers', params: { handle: profile.handle } }"
                ><strong v-if="!settings.display.hideProfileCounts">{{ formatCount(profile.followersCount, locale) }}</strong>
                {{ $t('profile.followers') }}</router-link
              >
            </li>
            <li>
              <router-link :to="{ name: 'follows', params: { handle: profile.handle } }"
                ><strong v-if="!settings.display.hideProfileCounts">{{ formatCount(profile.followsCount, locale) }}</strong>
                {{ $t('profile.following') }}</router-link
              >
            </li>
            <li v-if="!settings.display.hideProfileCounts">
              <strong>{{ formatCount(profile.postsCount, locale) }}</strong> {{ $t('profile.posts') }}
            </li>
          </ul>
          <RichTextView v-if="profile.description" :text="description.text" :facets="description.facets" class="mt-2" />
          <ul v-if="websites.length" class="profile__websites">
            <li v-for="w in websites" :key="w.url">
              <v-icon icon="mdi-link-variant" size="16" />
              <a :href="w.url" target="_blank" rel="noopener noreferrer nofollow ugc">{{ w.title }}</a>
            </li>
          </ul>
          <router-link
            v-if="knownFollowersText && settings.features.knownFollowers"
            :to="{ name: 'knownFollowers', params: { handle: profile.did } }"
            class="profile__known"
          >
            <span class="profile__known-avatars" aria-hidden="true">
              <UserAvatar
                v-for="f in profile.viewer?.knownFollowers?.followers.slice(0, 3)"
                :key="f.did"
                :profile="f"
                :size="24"
                :link="false"
              />
            </span>
            {{ knownFollowersText }}
          </router-link>
          <router-link
            v-if="profile.associated?.labeler && settings.features.labelers"
            :to="{ name: 'labeler', params: { did: profile.did } }"
            class="profile__labeler"
          >
            <v-icon icon="mdi-shield-half-full" size="18" />{{ $t('moderationPlus.labelerSettings') }}
          </router-link>
          <div v-if="isMe" class="profile__links">
            <router-link v-if="settings.features.lists" :to="{ name: 'lists' }">{{ $t('lists.title') }}</router-link>
            <router-link :to="{ name: 'mutes' }">{{ $t('nav.mutes') }}</router-link>
            <router-link :to="{ name: 'blocks' }">{{ $t('nav.blocks') }}</router-link>
          </div>
        </div>
      </section>

      <v-alert v-if="profile.viewer?.blocking || profile.viewer?.blockedBy" type="info" variant="tonal" class="ma-4">
        {{ profile.viewer?.blocking ? $t('profile.youBlocked') : $t('profile.blockedYou') }}
        <div v-if="blockExpiryText" class="text-body-small mt-1">{{ blockExpiryText }}</div>
        <!-- ブロックされても自分のフォローは残るため、解除できるようにする -->
        <div v-if="profile.viewer?.blockedBy && !isMe && settings.features.unfollowBlocker" class="mt-3">
          <v-btn
            variant="outlined"
            size="small"
            prepend-icon="mdi-account-remove-outline"
            :loading="unfollowingBlocker"
            :disabled="blockerUnfollowed"
            @click="onUnfollowBlocker"
          >
            {{ blockerUnfollowed ? $t('profile.blockerUnfollowed') : $t('profile.unfollowBlocker') }}
          </v-btn>
        </div>
      </v-alert>
      <template v-else>
        <v-tabs v-model="tab" :show-arrows="mdAndUp" class="profile__tabs" :aria-label="$t('profile.tabsLabel')">
          <v-tab value="posts">{{ $t('profile.tabs.posts') }}</v-tab>
          <v-tab value="replies">{{ $t('profile.tabs.replies') }}</v-tab>
          <v-tab value="media">{{ $t('profile.tabs.media') }}</v-tab>
          <v-tab value="videos">{{ $t('profile.tabs.videos') }}</v-tab>
          <v-tab v-if="isMe" value="likes">{{ $t('profile.tabs.likes') }}</v-tab>
          <v-tab v-if="settings.features.starterPacks && (isMe || profile.associated?.starterPacks)" value="starterPacks">{{
            $t('profile.tabs.starterPacks')
          }}</v-tab>
        </v-tabs>
        <template v-if="tab === 'starterPacks'">
          <div v-if="isMe" class="pa-3">
            <v-btn variant="outlined" prepend-icon="mdi-plus" :to="{ name: 'starterPackEdit' }">{{ $t('starterPack.create') }}</v-btn>
          </div>
          <StarterPackItem v-for="sp in starterPacks" :key="sp.uri" :pack="sp" />
          <InfiniteLoader
            :loading="spLoading"
            :done="spDone"
            :error="spError"
            :empty="starterPacks.length === 0"
            :empty-text="$t('starterPack.none')"
            @load="loadStarterPacks"
          />
        </template>
        <template v-else-if="gridAvailable">
          <!-- メディア・動画タブの表示方法 (#50) -->
          <div class="profile__view-mode" role="group" :aria-label="$t('displayPlus.media.viewMode')">
            <v-btn
              icon="mdi-view-grid-outline"
              size="small"
              :variant="settings.display.mediaGridView ? 'tonal' : 'text'"
              :aria-label="$t('displayPlus.media.grid')"
              :aria-pressed="settings.display.mediaGridView"
              @click="settings.display.mediaGridView = true"
            />
            <v-btn
              icon="mdi-view-agenda-outline"
              size="small"
              :variant="settings.display.mediaGridView ? 'text' : 'tonal'"
              :aria-label="$t('displayPlus.media.list')"
              :aria-pressed="!settings.display.mediaGridView"
              @click="settings.display.mediaGridView = false"
            />
          </div>
          <MediaGrid
            v-if="settings.display.mediaGridView"
            :key="`grid-${tab}`"
            :items="items"
            :loading="loading"
            :done="done"
            :error="feedError"
            @load="loadMore"
          />
          <FeedList
            v-else
            :key="tab"
            :items="items"
            :loading="loading"
            :done="done"
            :error="feedError"
            :domain-mute="false"
            :hide-reposters="false"
            @load="loadMore"
            @deleted="(uri) => remove((i) => i.post.uri === uri)"
          />
        </template>
        <FeedList
          v-else
          :key="tab"
          :items="items"
          :loading="loading"
          :done="done"
          :error="feedError"
          :soft-mute="false"
          :domain-mute="false"
          :hide-reposters="false"
          @load="loadMore"
          @deleted="(uri) => remove((i) => i.post.uri === uri)"
        />
      </template>
    </template>

    <AddToListDialog v-if="profile && settings.features.lists" v-model="addingToList" :profile="profile" />
    <MuteDurationDialog v-if="profile" v-model="choosingMute" :handle="profile.handle" @select="onMuteFor" />
    <BlockDialog v-if="profile" v-model="choosingBlock" :handle="profile.handle" @select="onBlockFor" />
    <v-dialog v-model="noteDialog" max-width="480">
      <v-card :title="note ? $t('displayPlus.notes.edit') : $t('displayPlus.notes.add')">
        <v-card-text>
          <p class="text-body-small text-medium-emphasis mb-3">{{ $t('displayPlus.notes.private') }}</p>
          <v-textarea
            v-model="noteDraft"
            :label="$t('displayPlus.notes.label')"
            :counter="MAX_NOTE_LENGTH"
            :maxlength="MAX_NOTE_LENGTH"
            variant="outlined"
            rows="4"
            auto-grow
          />
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-btn v-if="note" color="error" variant="text" @click="saveNote('')">{{ $t('displayPlus.notes.delete') }}</v-btn>
          <v-spacer />
          <v-btn variant="text" @click="noteDialog = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" @click="saveNote(noteDraft)">{{ $t('displayPlus.notes.save') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="confirmBlock" max-width="420">
      <v-card v-if="profile" :title="$t('profile.unblock')" :text="$t('profile.unblockConfirm')">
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
import { useDisplay } from 'vuetify'
import { computed, onActivated, onMounted, reactive, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isChatPermissionError, useChatAgent } from '@/lib/chat'
import { useBskyStore } from '@/stores/bsky'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@vueuse/core'
import { RichText } from '@atproto/api'
import type { AppBskyFeedGetAuthorFeed } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import VerifiedBadge from '@/components/common/VerifiedBadge.vue'
import RichTextView from '@/components/post/RichTextView.vue'
import FeedList from '@/components/post/FeedList.vue'
import MediaGrid from '@/components/post/MediaGrid.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import StarterPackItem from '@/components/common/StarterPackItem.vue'
import type { StarterPackViewBasic } from '@/lib/starterPack'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { toggleFollow, toggleMute, toggleBlock, unfollowByDid } from '@/lib/actions'
import AddToListDialog from '@/components/lists/AddToListDialog.vue'
import MuteDurationDialog from '@/components/common/MuteDurationDialog.vue'
import BlockDialog from '@/components/common/BlockDialog.vue'
import { isRepostHidden, MAX_HIDDEN_REPOSTERS, setRepostsHidden } from '@/lib/repostFilter'
import { blockExpiryOf, blockFor, isSoftMuted, muteExpiryOf, muteFor, setBlockExpiry, setMuteExpiry, setSoftMute } from '@/lib/mutes'
import type { MuteDuration } from '@/lib/mutes'
import { profileModeration, uiOf, causeLabels } from '@/lib/moderation'
import { formatCount, formatJoinedMonth } from '@/lib/format'
import { getNote, MAX_NOTE_LENGTH, normalizeNote } from '@/lib/profileNotes'
import { bskyAppUrl, paramString, safeHttpUrl } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'
import type { FeedViewPost, ProfileViewDetailed } from '@/types'

type Tab = 'posts' | 'replies' | 'media' | 'videos' | 'likes' | 'starterPacks'

// スマートフォンではタブの左右矢印を出さず、スワイプで横スクロールさせる
const { mdAndUp } = useDisplay()
const route = useRoute()
const router = useRouter()
const bsky = useBskyStore()
const { t, locale } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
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
// 自分用メモ (この端末だけに保存する)
const uid = useId()
const note = computed(() =>
  settings.features.profileNotes && !isMe.value ? getNote(settings.profileNotes, accounts.activeDid, profile.value?.did) : '',
)
const noteDialog = ref(false)
const noteDraft = ref('')
function openNote() {
  noteDraft.value = note.value
  noteDialog.value = true
}
function saveNote(text: string) {
  const did = profile.value?.did
  if (!did) return
  settings.setProfileNote(accounts.activeDid, did, text)
  noteDialog.value = false
  toast.success(t(normalizeNote(text) ? 'displayPlus.notes.saved' : 'displayPlus.notes.deleted'))
}

const gridAvailable = computed(() => settings.features.mediaGrid && (tab.value === 'media' || tab.value === 'videos'))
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

// ライブ配信中の表示 (app.bsky.actor.status#live)
const isLive = computed(() => {
  const s = profile.value?.status
  return Boolean(
    s && s.status === 'app.bsky.actor.status#live' && s.isActive !== false && (!s.expiresAt || new Date(s.expiresAt) > new Date()),
  )
})
const liveEmbed = computed(() => {
  const embed = profile.value?.status?.embed
  return embed && embed.$type === 'app.bsky.embed.external#view' ? (embed as { external: { uri: string; title?: string } }).external : null
})
const liveUrl = computed(() => (isLive.value ? safeHttpUrl(liveEmbed.value?.uri) : null))
const liveTitle = computed(() => liveEmbed.value?.title ?? '')

// 登録日 (#102。getProfile の createdAt を表示言語で「2023年4月」のように表示する)
const joinedText = computed(() => {
  if (!settings.features.profileJoinedDate) return ''
  const month = formatJoinedMonth(profile.value?.createdAt, locale.value)
  return month ? t('smallProfile.joined', { date: month }) : ''
})

// Web サイト (profile.website) とリンク (app.bsky.actor.link)
const websites = computed(() => {
  const list: { url: string; title: string }[] = []
  const site = safeHttpUrl(profile.value?.website)
  if (site) list.push({ url: site, title: site.replace(/^https?:\/\//, '').replace(/\/$/, '') })
  for (const link of profile.value?.links ?? []) {
    const url = safeHttpUrl(link.url)
    if (url && !list.some((w) => w.url === url)) list.push({ url, title: link.title || url.replace(/^https?:\/\//, '') })
  }
  return list
})

// 自分がフォローしている人のうち、このアカウントをフォローしている人
const knownFollowersText = computed(() => {
  const known = profile.value?.viewer?.knownFollowers
  if (!known || !known.count || isMe.value) return ''
  const names = known.followers.slice(0, 2).map((f) => f.displayName || f.handle)
  const rest = known.count - names.length
  return rest > 0
    ? t('profile.knownFollowersMore', { names: names.join('、'), n: rest })
    : t('profile.knownFollowers', { names: names.join('、') })
})

// DM を送れるか (相手の chat.bsky.actor.declaration: all / following / none。未設定は following)
const canMessage = computed(() => {
  const p = profile.value
  if (!p || isMe.value || p.viewer?.blocking || p.viewer?.blockedBy || bsky.chatUnavailable || !settings.features.chat) return false
  const allow = p.associated?.chat?.allowIncoming ?? 'following'
  if (allow === 'none') return false
  if (allow === 'following') return Boolean(p.viewer?.followedBy)
  return true
})
const openingChat = ref(false)

async function openChat() {
  const p = profile.value
  if (!p) return
  openingChat.value = true
  try {
    const chat = useChatAgent()
    const { data } = await chat.chat.bsky.convo.getConvoAvailability({ members: [p.did] })
    if (!data.canChat) {
      toast.error(t('chat.cannotMessage', { handle: p.handle }))
      return
    }
    const convo = data.convo ?? (await chat.chat.bsky.convo.getConvoForMembers({ members: [p.did] })).data.convo
    router.push({ name: 'chatConvo', params: { convoId: convo.id } })
  } catch (e) {
    if (isChatPermissionError(e)) {
      bsky.chatUnavailable = true
      toast.error(t('chat.unavailable'))
    } else {
      catchError(e)
    }
  } finally {
    openingChat.value = false
  }
}

// 新着投稿の通知 (app.bsky.notification.putActivitySubscription)
const subscription = reactive({ post: false, reply: false })
watch(
  () => profile.value?.viewer?.activitySubscription,
  (sub) => {
    subscription.post = Boolean(sub?.post)
    subscription.reply = Boolean(sub?.reply)
  },
  { immediate: true },
)
const subscribed = computed(() => subscription.post || subscription.reply)
const canSubscribe = computed(() => {
  const p = profile.value
  if (!p || isMe.value || p.viewer?.blocking || p.viewer?.blockedBy) return false
  const allow = p.associated?.activitySubscription?.allowSubscriptions ?? 'followers'
  if (allow === 'none') return false
  if (allow === 'mutuals') return Boolean(p.viewer?.following && p.viewer?.followedBy)
  return Boolean(p.viewer?.following)
})

async function saveSubscription() {
  const p = profile.value
  if (!p) return
  if (!subscription.post) subscription.reply = false
  const next = { post: subscription.post, reply: subscription.reply }
  await run(async () => {
    await useAgent().app.bsky.notification.putActivitySubscription({ subject: p.did, activitySubscription: next })
    if (p.viewer) p.viewer.activitySubscription = next
    toast.success(t(next.post ? 'profile.subscribed' : 'profile.unsubscribed'))
  })
}

const FILTERS: Record<Exclude<Tab, 'likes' | 'starterPacks'>, AppBskyFeedGetAuthorFeed.QueryParams['filter']> = {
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
  if (tab.value === 'starterPacks') return { items: [] }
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

const {
  items: starterPacks,
  loading: spLoading,
  done: spDone,
  error: spError,
  loadMore: loadStarterPacks,
  reset: resetStarterPacks,
} = useFeed<StarterPackViewBasic>(
  async (cursor) => {
    const did = profile.value?.did
    if (!did) return { items: [] }
    const { data } = await useAgent().app.bsky.graph.getActorStarterPacks({ actor: did, cursor, limit: 30 })
    return { items: data.starterPacks, cursor: data.cursor }
  },
  { keyOf: (sp) => sp.uri },
)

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

const addingToList = ref(false)
const choosingMute = ref(false)
const softMuted = computed(() => Boolean(profile.value && isSoftMuted(accounts.activeDid, profile.value.did)))
const muteExpiry = computed(() =>
  profile.value?.viewer?.muted && settings.features.timedMute ? muteExpiryOf(accounts.activeDid, profile.value.did) : null,
)
const muteExpiryText = computed(() =>
  muteExpiry.value ? t('moderationPlus.mutedUntil', { time: new Date(muteExpiry.value.until).toLocaleString(locale.value) }) : undefined,
)

function onMute() {
  const target = profile.value
  if (!target) return
  // ミュートするときは期間を選ぶ (期限付きミュートがオンのとき)
  if (!target.viewer?.muted && settings.features.timedMute) {
    choosingMute.value = true
    return
  }
  run(async () => {
    await toggleMute(target)
    if (!target.viewer?.muted) setMuteExpiry(accounts.activeDid, target, null)
  })
}

function onMuteFor(duration: MuteDuration) {
  const target = profile.value
  const myDid = accounts.activeDid
  if (!target || !myDid) return
  run(async () => {
    await muteFor(myDid, target, duration)
    toast.success(t('moderationPlus.muted'))
  })
}

function onSoftMute() {
  const target = profile.value
  if (!target) return
  const on = !softMuted.value
  setSoftMute(accounts.activeDid, target, on)
  toast.success(t(on ? 'moderationPlus.softMuted' : 'moderationPlus.softUnmuted'))
}

// この人のリポストを隠す (#104)。端末にだけ保存する
const repostsHidden = computed(() => Boolean(profile.value && isRepostHidden(accounts.activeDid, profile.value.did)))
function onHideReposts() {
  const target = profile.value
  if (!target) return
  const on = !repostsHidden.value
  const result = setRepostsHidden(accounts.activeDid, target, on)
  if (result === 'full') toast.error(t('repostFilter.full', { n: MAX_HIDDEN_REPOSTERS }))
  else if (result === 'ok') toast.success(t(on ? 'repostFilter.hidden' : 'repostFilter.shown'))
}

// ブロックは期間を選ぶダイアログ (#107)、解除は確認ダイアログを開く
const choosingBlock = ref(false)
const blockExpiry = computed(() =>
  profile.value?.viewer?.blocking && settings.features.timedBlock ? blockExpiryOf(accounts.activeDid, profile.value.did) : null,
)
const blockExpiryText = computed(() =>
  blockExpiry.value ? t('smallProfile.block.until', { time: new Date(blockExpiry.value.until).toLocaleString(locale.value) }) : undefined,
)

function onBlock() {
  if (profile.value?.viewer?.blocking) confirmBlock.value = true
  else choosingBlock.value = true
}

function onBlockFor(duration: MuteDuration) {
  const target = profile.value
  const myDid = accounts.activeDid
  if (!target || !myDid) return
  run(async () => {
    await blockFor(myDid, target, duration)
    toast.success(t('smallProfile.block.done'))
    await load()
  })
}

/** ブロックを解除する */
async function doBlock() {
  confirmBlock.value = false
  const target = profile.value
  if (!target?.viewer?.blocking) return
  await run(async () => {
    await toggleBlock(target)
    setBlockExpiry(accounts.activeDid, target, null)
    await load()
  })
}

const unfollowingBlocker = ref(false)
const blockerUnfollowed = ref(false)

/** 自分をブロックした相手へのフォローを探して解除する (相手の情報が見えないため、自分の follow レコードから探す) */
async function onUnfollowBlocker() {
  const target = profile.value
  const myDid = accounts.activeDid
  if (!target || !myDid) return
  unfollowingBlocker.value = true
  try {
    const n = await unfollowByDid(myDid, target.did)
    blockerUnfollowed.value = true
    toast.success(n ? t('profile.blockerUnfollowed') : t('profile.notFollowing'))
  } catch (e) {
    catchError(e)
  } finally {
    unfollowingBlocker.value = false
  }
}

async function copyLink() {
  if (!profile.value) return
  await copy(bskyAppUrl(`at://${profile.value.did}`, profile.value.handle))
  toast.success(t('common.copied'))
}

watch(tab, (v) => {
  if (!profile.value) return
  if (v === 'starterPacks') resetStarterPacks()
  else reset()
})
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
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;

  /* アイコンはバナーに重ねるが、ボタンはバナーの下に置く (ヘッダーはバナーから 44px 上に食い込んでいる) */
  padding-top: 52px;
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

.profile__joined {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 8px 0 0;
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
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

.profile__pronouns {
  margin-left: 8px;
  opacity: 0.85;
}

.profile__live {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  max-width: 100%;
}

.profile__live-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile__websites {
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  overflow-wrap: anywhere;
}

.profile__known {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-size: var(--font-size-14);
}

.profile__known-avatars {
  display: inline-flex;
}

.profile__known-avatars > * + * {
  margin-left: -8px;
}

.profile__links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 8px;
}

.profile__labeler {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 8px;
}

.profile__tabs {
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.profile__note {
  margin-top: 8px;
  padding: 8px 12px;
  border-left: 3px solid rgb(var(--v-theme-primary));
  background: rgb(var(--v-theme-on-surface), 0.04);
  border-radius: 4px;
}

.profile__note-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.profile__note-title {
  font-size: var(--font-size-14);
  font-weight: bold;
  margin: 0;
}

.profile__note-text {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.profile__view-mode {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  padding: 4px 8px;
}
</style>
