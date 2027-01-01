<template>
  <div class="post-actions" role="group" :aria-label="$t('post.actions')" @click.stop>
    <v-btn
      variant="text"
      size="small"
      prepend-icon="mdi-comment-outline"
      data-shortcut="reply"
      :disabled="post.viewer?.replyDisabled"
      :to="{ name: 'reply', params: { uri: post.uri } }"
      :aria-label="settings.display.hideCounts ? $t('post.reply') : $t('post.replyWithCount', { n: post.replyCount ?? 0 })"
    >
      {{ settings.display.hideCounts ? '' : formatCount(post.replyCount, locale) }}
    </v-btn>

    <v-menu>
      <template #activator="{ props: menuProps }">
        <v-btn
          v-bind="menuProps"
          variant="text"
          size="small"
          prepend-icon="mdi-repeat"
          data-shortcut="repost"
          :color="post.viewer?.repost ? 'success' : undefined"
          :aria-label="
            settings.display.hideCounts
              ? $t(post.viewer?.repost ? 'post.undoRepost' : 'post.repost')
              : $t(post.viewer?.repost ? 'post.undoRepostWithCount' : 'post.repostWithCount', { n: post.repostCount ?? 0 })
          "
          :aria-pressed="Boolean(post.viewer?.repost)"
        >
          {{ settings.display.hideCounts ? '' : formatCount(post.repostCount, locale) }}
        </v-btn>
      </template>
      <v-list density="compact">
        <v-list-item
          prepend-icon="mdi-repeat"
          :title="post.viewer?.repost ? $t('post.undoRepost') : $t('post.repost')"
          @click="run(() => toggleRepost(post))"
        />
        <v-list-item
          prepend-icon="mdi-format-quote-close"
          :title="$t('post.quote')"
          :disabled="post.viewer?.embeddingDisabled"
          :to="{ name: 'quote', params: { uri: post.uri } }"
        />
      </v-list>
    </v-menu>

    <v-btn
      variant="text"
      size="small"
      :prepend-icon="post.viewer?.like ? 'mdi-heart' : 'mdi-heart-outline'"
      data-shortcut="like"
      :color="post.viewer?.like ? 'error' : undefined"
      :aria-label="
        settings.display.hideCounts
          ? $t(post.viewer?.like ? 'post.unlike' : 'post.like')
          : $t(post.viewer?.like ? 'post.unlikeWithCount' : 'post.likeWithCount', { n: post.likeCount ?? 0 })
      "
      :aria-pressed="Boolean(post.viewer?.like)"
      @click="run(() => toggleLike(post))"
    >
      {{ settings.display.hideCounts ? '' : formatCount(post.likeCount, locale) }}
    </v-btn>

    <v-btn
      v-if="settings.features.bookmarks"
      variant="text"
      size="small"
      :icon="post.viewer?.bookmarked ? 'mdi-bookmark' : 'mdi-bookmark-outline'"
      :color="post.viewer?.bookmarked ? 'primary' : undefined"
      :aria-label="post.viewer?.bookmarked ? $t('post.unbookmark') : $t('post.bookmark')"
      :aria-pressed="Boolean(post.viewer?.bookmarked)"
      @click="onBookmark"
    />

    <v-menu>
      <template #activator="{ props: menuProps }">
        <v-btn v-bind="menuProps" variant="text" size="small" icon="mdi-dots-horizontal" :aria-label="$t('post.more')" />
      </template>
      <v-list density="compact">
        <v-list-item
          v-if="settings.features.translation && settings.translation.apiKey && record?.text"
          prepend-icon="mdi-translate"
          :title="$t('post.translate')"
          @click="$emit('translate')"
        />
        <v-list-item prepend-icon="mdi-link-variant" :title="$t('post.copyLink')" @click="copyLink(false)" />
        <v-list-item
          v-if="settings.features.permalink"
          prepend-icon="mdi-link-lock"
          :title="$t('post.copyPermalink')"
          @click="copyLink(true)"
        />
        <template v-if="settings.features.engagementLists">
          <v-list-item
            prepend-icon="mdi-heart-outline"
            :title="$t('post.likedBy')"
            :to="{ name: 'postLikes', params: { uri: post.uri } }"
          />
          <v-list-item
            prepend-icon="mdi-repeat"
            :title="$t('post.repostedByList')"
            :to="{ name: 'postReposts', params: { uri: post.uri } }"
          />
          <v-list-item
            prepend-icon="mdi-format-quote-close"
            :title="$t('post.quotes')"
            :to="{ name: 'postQuotes', params: { uri: post.uri } }"
          />
        </template>
        <!-- 別のアカウントでいいね・リポスト (#177) -->
        <v-list-item
          v-if="settings.features.actAsOtherAccount && hasOtherAccounts"
          prepend-icon="mdi-account-switch-outline"
          :title="$t('multiAccount.act.menu')"
          @click="openOtherAccounts"
        />
        <v-list-item
          v-if="settings.features.threadMute"
          :prepend-icon="post.viewer?.threadMuted ? 'mdi-bell-outline' : 'mdi-bell-off-outline'"
          :title="post.viewer?.threadMuted ? $t('post.unmuteThread') : $t('post.muteThread')"
          @click="onMuteThread"
        />
        <v-list-item
          v-if="isMine && settings.features.pinPost"
          :prepend-icon="post.viewer?.pinned ? 'mdi-pin-off-outline' : 'mdi-pin-outline'"
          :title="post.viewer?.pinned ? $t('post.unpin') : $t('post.pin')"
          @click="onPin"
        />
        <v-list-item
          prepend-icon="mdi-open-in-new"
          :title="$t('post.openInBsky')"
          :href="bskyAppUrl(post.uri, post.author.handle)"
          target="_blank"
          rel="noopener noreferrer"
        />
        <v-list-item
          v-if="settings.features.videoDownload && hasVideo"
          prepend-icon="mdi-download-outline"
          :title="$t('composePlus.downloadVideo')"
          @click="onDownloadVideo"
        />
        <v-list-item prepend-icon="mdi-content-copy" :title="$t('post.copyText')" :disabled="!record?.text" @click="copyText" />
        <!-- 通知から投稿者をミュート・ブロック (#109) -->
        <template v-if="authorActions && !isMine">
          <v-list-item
            prepend-icon="mdi-volume-off"
            :title="$t('smallProfile.notification.muteAuthor')"
            @click="authorModeration?.mute()"
          />
          <v-list-item
            prepend-icon="mdi-account-cancel"
            :title="$t('smallProfile.notification.blockAuthor')"
            @click="authorModeration?.block()"
          />
        </template>
        <v-list-item prepend-icon="mdi-flag-outline" :title="$t('post.report')" :to="{ name: 'reportPost', params: { uri: post.uri } }" />
        <v-list-item
          v-if="isMine"
          prepend-icon="mdi-delete-outline"
          base-color="error"
          :title="$t('post.delete')"
          @click="confirmDelete = true"
        />
      </v-list>
    </v-menu>

    <AuthorModeration
      v-if="authorActions && !isMine"
      ref="authorModeration"
      :author="post.author"
      @hidden="$emit('authorHidden', $event)"
    />
    <OtherAccountActionsDialog v-if="otherOpened" v-model="otherOpen" :post="post" />
    <v-dialog v-model="confirmDelete" max-width="400">
      <v-card :title="$t('post.deleteConfirmTitle')" :text="$t('post.deleteConfirm')">
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmDelete = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" @click="doDelete">{{ $t('post.delete') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import AuthorModeration from '@/components/common/AuthorModeration.vue'
import OtherAccountActionsDialog from '@/components/post/OtherAccountActionsDialog.vue'
import { otherSignedInAccounts } from '@/lib/multiAccount'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@vueuse/core'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { toggleLike, toggleRepost, deletePost, toggleBookmark, toggleThreadMute, togglePinPost } from '@/lib/actions'
import { formatCount } from '@/lib/format'
import { saveFetchedFile } from '@/lib/saveFile'
import { bskyAppUrl } from '@/lib/uri'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { PostView } from '@/types'
import { recordOf, videoCidOf } from '@/lib/post'

const props = defineProps<{
  post: PostView
  /** メニューに投稿者のミュート・ブロックを出す (通知 #109) */
  authorActions?: boolean
}>()
const emit = defineEmits<{ deleted: [uri: string]; translate: []; authorHidden: [did: string] }>()
const authorModeration = useTemplateRef<InstanceType<typeof AuthorModeration>>('authorModeration')

const { t, locale } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { copy } = useClipboard({ legacy: true })
const { catchError } = useCatchError()
const toast = useToast()
const confirmDelete = ref(false)

const record = computed(() => recordOf(props.post))
const isMine = computed(() => props.post.author.did === accounts.activeDid)
const hasVideo = computed(() => Boolean(videoCidOf(props.post)))

// #177 別のアカウントでいいね・リポスト (ダイアログは開いたときに初めて作る)
const hasOtherAccounts = computed(() => otherSignedInAccounts(accounts.accounts, accounts.activeDid).length > 0)
const otherOpen = ref(false)
const otherOpened = ref(false)
function openOtherAccounts() {
  otherOpened.value = true
  otherOpen.value = true
}

/** 動画を元の mp4 のまま保存する (投稿者の PDS から取得。処理は使うときだけ読み込む) */
const videoLoading = ref(false)
async function onDownloadVideo() {
  if (videoLoading.value) return
  videoLoading.value = true
  toast.info(t('composePlus.downloadingVideo'))
  try {
    const { fetchVideo } = await import('@/lib/videoDownload')
    const video = await fetchVideo(props.post)
    await saveFetchedFile(video.blob, video.name)
  } catch {
    toast.error(t('composePlus.downloadVideoFailed'))
  } finally {
    videoLoading.value = false
  }
}

async function run(fn: () => Promise<unknown>) {
  try {
    await fn()
  } catch (e) {
    catchError(e)
  }
}

function onBookmark() {
  run(async () => {
    const adding = !props.post.viewer?.bookmarked
    await toggleBookmark(props.post, { forgetPrivate: settings.features.privateBookmarks })
    toast.success(t(adding ? 'post.bookmarked' : 'post.unbookmarked'))
  })
}

function onMuteThread() {
  // スレッドのミュートは起点の投稿に対して行う
  const root = record.value?.reply?.root.uri ?? props.post.uri
  run(async () => {
    await toggleThreadMute(props.post, root)
    toast.success(t(props.post.viewer?.threadMuted ? 'post.threadMuted' : 'post.threadUnmuted'))
  })
}

function onPin() {
  run(async () => {
    await togglePinPost(props.post)
    toast.success(t(props.post.viewer?.pinned ? 'post.pinnedToProfile' : 'post.unpinnedFromProfile'))
  })
}

/** permanent: ハンドルの代わりに DID を使い、ハンドルが変わっても切れないリンクにする */
async function copyLink(permanent: boolean) {
  await copy(permanent ? bskyAppUrl(props.post.uri) : bskyAppUrl(props.post.uri, props.post.author.handle))
  toast.success(t('common.copied'))
}

async function copyText() {
  await copy(record.value?.text ?? '')
  toast.success(t('common.copied'))
}

async function doDelete() {
  confirmDelete.value = false
  await run(async () => {
    await deletePost(props.post.uri)
    toast.success(t('post.deleted'))
    emit('deleted', props.post.uri)
  })
}
</script>

<style scoped>
.post-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 4px;
  margin-top: 4px;
  margin-left: -8px;
}
</style>
