<template>
  <div class="page">
    <PageHeader :title="title">
      <template #actions>
        <template v-if="mode === 'post' && settings.features.drafts">
          <v-btn
            variant="text"
            :aria-label="$t('drafts.open')"
            prepend-icon="mdi-file-document-edit-outline"
            :disabled="Boolean(continueFrom) || postingAsOther"
            @click="openDrafts"
          >
            <span class="d-none d-sm-inline">{{ $t('drafts.open') }}</span>
          </v-btn>
        </template>
        <v-btn color="primary" variant="flat" :loading="sending" :disabled="!canSend" @click="send">
          {{ mode === 'reply' ? $t('compose.reply') : $t('compose.post') }}
        </v-btn>
      </template>
    </PageHeader>

    <div v-if="target && !continueFrom" class="compose__target" inert>
      <PostItem :post="target" />
    </div>

    <div class="compose">
      <UserAvatar :profile="posterAccount ?? accounts.active" :size="42" :link="false" />
      <div
        class="compose__main"
        :class="{ 'compose__main--drop': dragging }"
        @paste="onPaste"
        @dragenter="onDragEnter"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
      >
        <!-- 投稿するアカウント (#106)。表示中のアカウントと違うときは、はっきり示す -->
        <template v-if="settings.features.composeAsAccount">
          <ComposeAccountPicker
            v-if="multi"
            :model-value="posterDid"
            :disabled="sending || Boolean(continueFrom) || Boolean(video)"
            @update:model-value="postAsDid = $event"
          />
          <p v-if="multi && video" class="compose__hint text-body-small mt-0 mb-2">{{ $t('multiAccount.compose.videoLocked') }}</p>
          <v-alert v-if="!posterSignedIn" type="error" variant="tonal" density="compact" class="mb-3" role="alert">
            {{ $t('multiAccount.compose.gone') }}
            <div v-if="postAsDid && accounts.isLoggedIn" class="mt-1">
              <v-btn size="small" variant="outlined" :disabled="sending" @click="postAsDid = null">
                {{ $t('multiAccount.compose.useActive') }}
              </v-btn>
            </div>
          </v-alert>
          <v-alert v-else-if="postingAsOther" type="info" variant="tonal" density="compact" class="mb-3 compose__as-other">
            <strong>{{ $t('multiAccount.compose.asOther', { handle: posterAccount?.handle, active: accounts.active?.handle }) }}</strong>
            <span class="d-block text-body-small mt-1">{{ $t('multiAccount.compose.otherLimits') }}</span>
          </v-alert>
        </template>
        <v-alert v-if="continueMismatch" type="error" variant="tonal" density="compact" class="mb-3" role="alert">
          {{ $t('multiAccount.compose.continueOther', { handle: continueAccount?.handle ?? '?' }) }}
        </v-alert>
        <v-alert v-if="targetIssue" type="error" variant="tonal" density="compact" class="mb-3" role="alert">
          {{ $t(`multiAccount.compose.target.${targetIssue}`) }}
        </v-alert>
        <p v-if="accountLoading" class="compose__hint text-body-small mt-0 mb-2" role="status">
          <v-progress-circular indeterminate size="14" width="2" />
          <span>{{ $t('multiAccount.compose.loading') }}</span>
        </p>
        <!-- 途中で失敗したとき。トーストは投稿ボタンに重なるため、画面の中で知らせる (#127) -->
        <v-alert v-if="continueFrom" type="warning" variant="tonal" density="compact" class="mb-3" role="alert">
          {{ $t('composeThread.partial', { n: postedCount }) }}
          <span v-if="partialReason" class="d-block text-body-small mt-1">{{ partialReason }}</span>
        </v-alert>
        <label :for="textareaId" class="sr-only">{{ $t('compose.label') }}</label>
        <v-textarea
          :id="textareaId"
          v-model="text"
          :placeholder="mode === 'reply' ? $t('compose.replyPlaceholder') : $t('compose.placeholder')"
          variant="outlined"
          auto-grow
          rows="5"
          autofocus
          :readonly="sending"
          hide-details
          @keydown.ctrl.enter="send"
          @keydown.meta.enter="send"
        />
        <EmojiAutocomplete v-if="settings.features.emojiAutocomplete" v-model="text" :input-id="textareaId" />

        <div v-if="images.length" class="compose__images">
          <figure v-for="(img, i) in images" :key="img.url" class="compose__image" :data-image-index="i">
            <img :src="img.url" :alt="img.alt" />
            <div v-if="images.length > 1" class="compose__image-move">
              <v-btn
                icon="mdi-chevron-left"
                size="x-small"
                :disabled="i === 0 || sending"
                :aria-label="$t('composeImages.moveBefore', { n: i + 1 })"
                @click="moveImage(i, -1)"
              />
              <v-btn
                icon="mdi-chevron-right"
                size="x-small"
                :disabled="i === images.length - 1 || sending"
                :aria-label="$t('composeImages.moveAfter', { n: i + 1 })"
                @click="moveImage(i, 1)"
              />
            </div>
            <v-btn
              icon="mdi-close"
              size="x-small"
              class="compose__image-remove"
              :disabled="sending"
              :aria-label="$t('compose.removeImage')"
              @click="removeImage(i)"
            />
            <v-text-field
              v-model="img.alt"
              :label="$t('compose.altText')"
              :readonly="sending"
              density="compact"
              variant="outlined"
              hide-details
              maxlength="2000"
              class="mt-1"
            />
            <!-- 埋め込み情報の説明は公開される ALT に自動では入れず、候補として示して利用者が選ぶ (#108) -->
            <div v-if="img.altSuggestion && !img.alt.trim()" class="compose__alt-suggestion">
              <p class="compose__alt-suggestion-label text-body-small">{{ $t('smallPost.altFromMetadata.suggestion') }}</p>
              <p class="compose__alt-suggestion-text text-body-small">{{ img.altSuggestion }}</p>
              <v-btn
                size="small"
                variant="tonal"
                class="compose__alt-use"
                prepend-icon="mdi-text-box-check-outline"
                @click="img.alt = img.altSuggestion"
              >
                {{ $t('smallPost.altFromMetadata.use') }}
              </v-btn>
            </div>
            <p v-else-if="img.altSuggestion && img.alt === img.altSuggestion" class="compose__alt-source text-body-small">
              {{ $t('smallPost.altFromMetadata.filled') }}
            </p>
          </figure>
        </div>

        <div v-if="video" class="compose__video">
          <div class="compose__video-preview">
            <img v-if="video.gif" :src="video.url" :alt="video.alt" />
            <video v-else :src="video.url" controls playsinline preload="metadata" :aria-label="video.alt || $t('post.video')" />
            <v-btn
              icon="mdi-close"
              size="x-small"
              class="compose__image-remove"
              :aria-label="$t('composePlus.removeVideo')"
              @click="removeVideo"
            />
          </div>
          <div class="compose__video-status" role="status" aria-live="polite">
            <template v-if="video.blob">{{ $t('composePlus.videoReady') }}</template>
            <template v-else-if="!video.error">
              {{ videoStatusText }}
              <v-progress-linear
                :model-value="video.percent ?? 0"
                :indeterminate="video.percent === null"
                color="primary"
                class="mt-1"
                :aria-label="videoStatusText"
              />
            </template>
          </div>
          <p v-if="video.error" class="text-error text-body-small mt-1" role="alert">{{ video.error }}</p>
          <p v-else-if="!video.blob" class="text-body-small text-medium-emphasis mt-1">{{ $t('composePlus.videoHelp') }}</p>
          <v-text-field
            v-model="video.alt"
            :label="$t('composePlus.videoAlt')"
            density="compact"
            variant="outlined"
            hide-details
            :maxlength="MAX_VIDEO_ALT"
            class="mt-3"
          />
        </div>

        <div class="compose__toolbar">
          <v-btn
            icon="mdi-image-plus-outline"
            variant="text"
            :disabled="images.length >= maxImages || Boolean(video) || sending"
            :aria-label="$t('compose.addImage')"
            @click="openFiles()"
          />
          <v-btn
            v-if="settings.features.videoUpload"
            icon="mdi-video-plus-outline"
            variant="text"
            :disabled="images.length > 0 || Boolean(video)"
            :aria-label="$t('composePlus.addVideo')"
            @click="openVideo()"
          />
          <v-select
            v-model="langs"
            :items="LANGUAGE_OPTIONS"
            item-title="title"
            item-value="value"
            :label="$t('compose.langs')"
            multiple
            chips
            closable-chips
            density="compact"
            variant="outlined"
            hide-details
            class="compose__langs"
            :rules="[(v) => v.length <= 3 || $t('compose.langsMax')]"
          />
          <span class="compose__counter" :class="{ 'text-error': remaining < 0 }" aria-live="polite">
            {{ remaining }}
          </span>
        </div>
        <template v-if="settings.features.threadCompose || continueFrom">
          <div v-for="(f, i) in followUps" :key="f.id" class="compose__followup">
            <v-textarea
              v-model="f.text"
              :label="$t('composeThread.nth', { n: i + 2 })"
              :readonly="sending"
              variant="outlined"
              auto-grow
              rows="3"
              hide-details
              @keydown.ctrl.enter="send"
              @keydown.meta.enter="send"
            />
            <div class="compose__followup-bar">
              <v-btn
                icon="mdi-close"
                size="small"
                variant="text"
                :disabled="sending || Boolean(continueFrom && numberThread)"
                :aria-label="$t('composeThread.remove', { n: i + 2 })"
                @click="removeFollowUp(i)"
              />
              <span class="compose__counter" :class="{ 'text-error': remainingOf(f.text, i) < 0 }" aria-live="polite">
                {{ remainingOf(f.text, i) }}
              </span>
            </div>
          </div>
          <v-btn
            v-if="followUps.length < MAX_FOLLOW_UPS && !(continueFrom && numberThread)"
            :disabled="sending"
            variant="text"
            size="small"
            prepend-icon="mdi-plus"
            class="mt-2"
            @click="addFollowUp"
          >
            {{ $t('composeThread.add') }}
          </v-btn>
          <v-checkbox
            v-if="followUps.length > 0 || continueFrom"
            v-model="numberThread"
            :disabled="sending || Boolean(continueFrom)"
            :label="$t('composeThread.numbering')"
            density="compact"
            hide-details
          />
        </template>
        <template v-if="settings.features.postTags && (tagsOpen || tags.length)">
          <div class="compose__tags">
            <v-text-field
              v-model="tagInput"
              :label="$t('smallPost.tags.label')"
              prepend-inner-icon="mdi-pound"
              density="compact"
              variant="outlined"
              :hint="$t('smallPost.tags.hint', { n: MAX_TAGS })"
              :error-messages="tagError ? $t(`smallPost.tags.problem.${tagError}`, { n: MAX_TAGS }) : undefined"
              :disabled="tags.length >= MAX_TAGS"
              maxlength="640"
              class="compose__tag-input"
              @update:model-value="tagError = null"
              @keydown.enter="onTagEnter"
            />
            <v-btn variant="outlined" class="compose__tag-add" :disabled="!tagInput.trim()" @click="addTagFromInput">{{
              $t('smallPost.tags.add')
            }}</v-btn>
          </div>
          <div v-if="tags.length" class="compose__tag-chips" role="group" :aria-label="$t('smallPost.tags.title')">
            <v-chip
              v-for="(tag, i) in tags"
              :key="tag"
              size="small"
              closable
              :close-label="$t('smallPost.tags.remove', { tag })"
              @click:close="tags.splice(i, 1)"
              >#{{ tag }}</v-chip
            >
          </div>
        </template>
        <p v-if="labelReminder" class="compose__hint text-body-small">
          <v-icon icon="mdi-information-outline" size="16" />
          <span>{{ $t('smallPost.labels.reminder') }}</span>
        </p>
        <div class="compose__options">
          <v-btn
            v-if="settings.features.postTags"
            variant="text"
            size="small"
            prepend-icon="mdi-pound"
            :aria-expanded="tagsOpen || tags.length > 0"
            @click="tagsOpen = !tagsOpen"
          >
            {{ tags.length ? $t('smallPost.tags.buttonWith', { n: tags.length }) : $t('smallPost.tags.button') }}
          </v-btn>
          <v-btn
            v-if="settings.features.composeLabels && hasMedia"
            variant="text"
            size="small"
            prepend-icon="mdi-shield-alert-outline"
            class="compose__label-btn"
            @click="labelsOpen = true"
          >
            <span class="text-truncate">{{ labelButtonText }}</span>
          </v-btn>
          <InteractionSettingsDialog
            v-if="settings.features.interactionSettings"
            v-model="interaction"
            :can-restrict-replies="mode !== 'reply'"
          />
          <v-btn
            v-if="mode === 'post' && settings.features.drafts"
            variant="text"
            size="small"
            prepend-icon="mdi-content-save-outline"
            :loading="savingDraft"
            :disabled="!text.trim() || sendingFollowUps.length > 0 || Boolean(continueFrom) || postingAsOther"
            @click="saveAsDraft"
          >
            {{ $t('drafts.save') }}
          </v-btn>
          <v-btn
            v-if="mode === 'post' && settings.features.scheduledPosts"
            variant="text"
            size="small"
            prepend-icon="mdi-clock-outline"
            :disabled="postingAsOther"
            @click="openSchedule"
          >
            {{
              scheduled.list.value.length
                ? $t('composePlus.scheduleWithCount', { n: scheduled.list.value.length })
                : $t('composePlus.schedule')
            }}
          </v-btn>
        </div>
      </div>
    </div>

    <v-dialog v-model="labelsOpen" max-width="480" scrollable>
      <v-card :title="$t('smallPost.labels.title')">
        <v-card-text>
          <p class="text-body-small mb-2">{{ $t('smallPost.labels.help') }}</p>
          <v-radio-group v-model="adultChoice" :label="$t('smallPost.labels.adult')" hide-details>
            <v-radio value="" :label="$t('smallPost.labels.none')" />
            <v-radio v-for="v in ADULT_LABELS" :key="v" :value="v">
              <template #label>
                <span class="compose__label-option">
                  <strong>{{ labelName(v) }}</strong>
                  <span class="text-body-small">{{ $t(`smallPost.labels.desc.${v}`) }}</span>
                </span>
              </template>
            </v-radio>
          </v-radio-group>
          <h3 class="text-title-small mt-3">{{ $t('smallPost.labels.other') }}</h3>
          <v-checkbox v-model="contentLabels.graphic" hide-details>
            <template #label>
              <span class="compose__label-option">
                <strong>{{ labelName(GRAPHIC_LABEL) }}</strong>
                <span class="text-body-small">{{ $t('smallPost.labels.desc.graphic') }}</span>
              </span>
            </template>
          </v-checkbox>
        </v-card-text>
        <v-card-actions>
          <v-btn variant="text" :disabled="!labelValues(contentLabels).length" @click="contentLabels = { ...NO_LABELS }">{{
            $t('smallPost.labels.clear')
          }}</v-btn>
          <v-spacer />
          <v-btn variant="text" @click="labelsOpen = false">{{ $t('common.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="scheduleOpen" max-width="520" scrollable>
      <v-card :title="$t('composePlus.scheduleTitle')">
        <v-card-text>
          <p class="text-body-small mb-3">{{ IS_ANDROID_APP ? $t('composePlus.scheduleNoticeApp') : $t('composePlus.scheduleNotice') }}</p>
          <v-text-field
            v-model="scheduleAt"
            type="datetime-local"
            :label="$t('composePlus.scheduleAt')"
            :min="scheduleMin"
            variant="outlined"
            density="comfortable"
            :error-messages="scheduleAt && scheduleProblem ? $t(`composePlus.scheduleProblem.${scheduleProblem}`) : undefined"
          />
          <p v-if="images.length || video" class="text-error text-body-small" role="alert">{{ $t('composePlus.scheduleNoMedia') }}</p>
          <p v-if="sendingFollowUps.length || continueFrom" class="text-error text-body-small" role="alert">
            {{ $t('composeThread.scheduleNoThread') }}
          </p>
          <div class="d-flex justify-end">
            <v-btn color="primary" variant="flat" :disabled="!canSchedule" @click="submitSchedule">
              {{ $t('composePlus.scheduleSubmit') }}
            </v-btn>
          </div>

          <h3 class="text-title-small mt-4 mb-1">{{ $t('composePlus.scheduledList') }}</h3>
          <p v-if="!scheduled.list.value.length" class="text-medium-emphasis">{{ $t('composePlus.scheduledEmpty') }}</p>
          <v-list v-else lines="two" density="compact">
            <v-list-item
              v-for="p in scheduled.list.value"
              :key="p.id"
              :title="p.text.length > 60 ? `${p.text.slice(0, 60)}…` : p.text || '—'"
            >
              <v-list-item-subtitle>{{
                $t('composePlus.scheduledAt', { date: formatScheduleDate(p.scheduledAt, locale) })
              }}</v-list-item-subtitle>
              <v-list-item-subtitle v-if="p.error" class="text-error">
                {{ $t('composePlus.scheduledError', { message: p.error }) }}
              </v-list-item-subtitle>
              <template #append>
                <v-btn
                  v-if="p.error"
                  icon="mdi-refresh"
                  variant="text"
                  :aria-label="$t('composePlus.scheduledRetry')"
                  @click="scheduled.retry(p.id)"
                />
                <v-btn
                  icon="mdi-delete-outline"
                  variant="text"
                  :aria-label="$t('composePlus.scheduledCancel')"
                  @click="cancelScheduled(p.id)"
                />
              </template>
            </v-list-item>
          </v-list>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="scheduleOpen = false">{{ $t('common.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="draftsOpen" max-width="520" scrollable>
      <v-card :title="$t('drafts.title')">
        <v-card-text>
          <div v-if="draftsLoading" class="d-flex justify-center pa-4">
            <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
          </div>
          <p v-else-if="!drafts.length" class="text-medium-emphasis">{{ $t('drafts.empty') }}</p>
          <v-list v-else lines="three">
            <v-list-item
              v-for="d in drafts"
              :key="d.id"
              :title="draftTitle(d)"
              :subtitle="$t('drafts.updatedAt', { date: formatDate(d.updatedAt, locale) })"
              @click="loadDraft(d)"
            >
              <template #append>
                <v-btn icon="mdi-delete-outline" variant="text" :aria-label="$t('drafts.delete')" @click.stop="removeDraft(d)" />
              </template>
            </v-list-item>
          </v-list>
          <p class="text-body-small text-medium-emphasis mt-2">{{ $t('drafts.mediaNotSaved') }}</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="draftsOpen = false">{{ $t('common.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useFileDialog } from '@vueuse/core'
import { RichText } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import PostItem from '@/components/post/PostItem.vue'
import InteractionSettingsDialog from '@/components/post/InteractionSettingsDialog.vue'
import EmojiAutocomplete from '@/components/post/EmojiAutocomplete.vue'
import ComposeAccountPicker from '@/components/post/ComposeAccountPicker.vue'
import { applyInteractionSettings, DEFAULT_INTERACTION, interactionFromPrefs } from '@/lib/postGates'
import { followUpTexts, MAX_FOLLOW_UPS, postFollowUps, threadNumbers, withThreadNumber } from '@/lib/threadCompose'
import type { ThreadPosition } from '@/lib/threadCompose'
import type { InteractionSettings } from '@/lib/postGates'
import { checkScheduleTime, formatScheduleDate, MAX_SCHEDULED, parseLocalDateTime, toLocalDateTime } from '@/lib/schedule'
import { useScheduledPosts } from '@/lib/useScheduledPosts'
import { deleteDraft, fromDraft, listDrafts, saveDraft } from '@/lib/drafts'
import type { DraftView } from '@/lib/drafts'
import { formatDate } from '@/lib/format'
import { useBskyStore } from '@/stores/bsky'
import { agentFor, NotSignedInError, resolvePds } from '@/lib/agent'
import { hasMultipleAccounts, replaceIfDefault, targetProblem } from '@/lib/multiAccount'
import { imageEmbedOf, prepareImage, MAX_GALLERY_IMAGES, MAX_IMAGES } from '@/lib/image'
import { descriptionFromFile } from '@/lib/imageDescription'
import { buildVideoEmbed, checkVideo, isGif, MAX_VIDEO_ALT, readVideoMeta, uploadVideo, VIDEO_TYPES, VideoUploadError } from '@/lib/video'
import type { UploadPhase } from '@/lib/video'
import { LANGUAGE_OPTIONS } from '@/lib/languages'
import { ADULT_LABELS, buildSelfLabels, GRAPHIC_LABEL, isAdultLabel, labelValues, NO_LABELS, shouldRemindLabels } from '@/lib/postLabels'
import type { ContentLabels } from '@/lib/postLabels'
import { BUILTIN_LABEL_KEYS } from '@/lib/moderation'
import { addTag, MAX_TAGS } from '@/lib/postTags'
import type { TagProblem } from '@/lib/postTags'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { notifyPosted } from '@/lib/feedSignals'
import { asError, isSignedIn } from '@/types'
import { useToast } from '@/common/toast'
import { paramString } from '@/lib/uri'
import { composeTagText } from '@/lib/hashtag'
import { composeIntentText } from '@/lib/intent'
import { recordOf } from '@/lib/post'
import type { PostRecord } from '@/lib/post'
import { AtpAgent } from '@atproto/api'
import type { $Typed, Agent, AppBskyEmbedGallery, AppBskyEmbedImages, AppBskyEmbedVideo, BlobRef } from '@atproto/api'
import type { PostView } from '@/types'
import { IS_ANDROID_APP } from '@/lib/platform'

// app.bsky.feed.post の text は 300 書記素 (grapheme) まで
const MAX_GRAPHEMES = 300

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const bsky = useBskyStore()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const toast = useToast()
const textareaId = useId()

const mode = route.name === 'reply' ? 'reply' : route.name === 'quote' ? 'quote' : 'post'
// 外部サイトからのリンク (/intent/compose?text=…) で開いたときは本文を入れておく (送信は利用者が行う)。
// at-uri があるリンクは引用の投稿画面に移るので、引用でも本文を受け取る (#243)
// ハッシュタグのメニューの「このタグで投稿」では、本文に #タグ を入れておく (#249)。
// タグは履歴の state で受け取る (アプリの中からだけ。外部のリンクからは入らない)
const text = ref(
  (mode === 'post' && settings.features.hashtagMenu ? composeTagText(window.history.state) : '') ||
    (mode !== 'reply' && settings.features.intentLinks ? composeIntentText(route.query) : ''),
)
interface DraftImage {
  file: File
  url: string
  alt: string
  /** 画像の埋め込み情報にあった説明 (ALT の候補。利用者がボタンで選んだときだけ入れる) (#108) */
  altSuggestion?: string
}

const images = ref<DraftImage[]>([])
/** アカウントの投稿言語の既定 (アカウントごとの設定。最大 3 件) */
const defaultLangs = (did: string | null) => [...settings.prefsFor(did).postLangs].filter(Boolean).slice(0, 3)
const langs = ref(defaultLangs(accounts.activeDid))
const target = ref<PostView | null>(null)
const sending = ref(false)
// 返信・引用の設定 (Bluesky の「投稿の既定設定」を初期値にする)
const interaction = ref<InteractionSettings>(
  bsky.prefs ? interactionFromPrefs(bsky.prefs.postInteractionSettings) : { ...DEFAULT_INTERACTION },
)

// ---- 投稿するアカウント (#106)。表示中のアカウントは切り替えず、選んだアカウントの Agent で投稿する ----
/** 選んだアカウント (null は表示中のアカウントに合わせる) */
const postAsDid = ref<string | null>(null)
/** 選ぶ入口を出すか (ログイン中のアカウントが 2 つ以上) */
const multi = computed(() => settings.features.composeAsAccount && hasMultipleAccounts(accounts.accounts))
// 選んだアカウントがログアウト・削除されても、表示中のアカウントに黙って戻さない (別のアカウントで投稿してしまわないように)
const posterDid = computed(() => (settings.features.composeAsAccount && postAsDid.value) || accounts.activeDid)
const posterAccount = computed(() => accounts.accounts.find((a) => a.did === posterDid.value) ?? null)
const posterSignedIn = computed(() => isSignedIn(posterAccount.value))
const postingAsOther = computed(() => Boolean(posterDid.value) && posterDid.value !== accounts.activeDid)
/** 返信・引用先の投稿 URI (KeepAlive のため setup で 1 回だけ読む) */
const targetUri = mode === 'post' ? '' : paramString(route.params.uri)
/** 返信・引用先を取得したアカウント (投稿するアカウントで取り直すまで投稿させない) */
const targetFor = ref<string | null>(null)
const accountLoading = ref(false)
// いまの既定値 (利用者が変えていなければ、アカウントを替えたときに新しいアカウントの既定値にする)
let langsDefault = [...langs.value]
let interactionDefault: InteractionSettings = { ...interaction.value, rules: [...interaction.value.rules] }
const interactionDefaults = new Map<string, InteractionSettings>()

/** アカウントの「投稿の既定設定」(Bluesky の preferences) */
async function interactionDefaultFor(did: string, agent: Agent): Promise<InteractionSettings> {
  if (did === bsky.userDid && bsky.prefs) return interactionFromPrefs(bsky.prefs.postInteractionSettings)
  const cached = interactionDefaults.get(did)
  if (cached) return cached
  const prefs = await agent.getPreferences()
  const value = interactionFromPrefs(prefs.postInteractionSettings)
  interactionDefaults.set(did, value)
  return value
}

const targetIssue = computed(() => {
  if (mode === 'post' || accountLoading.value || continueFrom.value || targetFor.value !== posterDid.value) return null
  return targetProblem(target.value, mode)
})

let accountSeq = 0
/** 投稿するアカウントで、返信・引用先 (見えるか・返信や引用の制限) と既定の設定を取り直す */
async function loadForAccount(did: string | null, { defaults }: { defaults: boolean }) {
  if (!did) return
  const seq = ++accountSeq
  accountLoading.value = true
  if (mode !== 'post') targetFor.value = null
  try {
    const agent = await agentFor(did)
    if (mode !== 'post') {
      const { data } = await agent.getPosts({ uris: [targetUri] })
      if (seq !== accountSeq) return
      target.value = data.posts[0] ?? null
      targetFor.value = did
      if (!target.value && !postingAsOther.value) toast.error(t('thread.notFound'))
    }
    if (!defaults) return
    const nextInteraction = await interactionDefaultFor(did, agent).catch(() => null)
    if (seq !== accountSeq) return
    if (nextInteraction) {
      interaction.value = replaceIfDefault(interaction.value, interactionDefault, nextInteraction)
      interactionDefault = nextInteraction
    }
    const nextLangs = defaultLangs(did)
    langs.value = replaceIfDefault(langs.value, langsDefault, nextLangs)
    langsDefault = nextLangs
  } catch (e) {
    if (seq !== accountSeq) return
    reportError(e)
  } finally {
    if (seq === accountSeq) accountLoading.value = false
  }
}

function reportError(e: unknown) {
  if (e instanceof NotSignedInError) {
    const handle = accounts.accounts.find((a) => a.did === e.did)?.handle ?? e.did
    toast.error(t('multiAccount.compose.notSignedIn', { handle }))
  } else {
    catchError(e)
  }
}

watch(posterDid, (did, prev) => {
  if (did !== prev) loadForAccount(did, { defaults: true })
})
// 内容ラベル (自己ラベル)。画像・動画を付けたときだけ選べる (#100)
const contentLabels = ref<ContentLabels>({ ...NO_LABELS })
const labelsOpen = ref(false)
const hasMedia = computed(() => images.value.length > 0 || Boolean(video.value))
// 付けられる画像の枚数 (#95: ギャラリーがオンなら 10 枚まで)
const maxImages = computed(() => (settings.features.galleryPost ? MAX_GALLERY_IMAGES : MAX_IMAGES))
const adultChoice = computed({
  get: () => contentLabels.value.adult ?? '',
  set: (v: string) => (contentLabels.value = { ...contentLabels.value, adult: isAdultLabel(v) ? v : null }),
})
const labelName = (v: string) => (BUILTIN_LABEL_KEYS[v] ? t(BUILTIN_LABEL_KEYS[v]) : v)
const labelButtonText = computed(() => {
  const values = labelValues(contentLabels.value)
  return values.length ? t('smallPost.labels.buttonWith', { labels: values.map(labelName).join('・') }) : t('smallPost.labels.button')
})
const labelReminder = computed(
  () =>
    settings.features.composeLabels && settings.features.composeLabelReminder && shouldRemindLabels(contentLabels.value, hasMedia.value),
)
// 投稿タグ (本文の外に付けるタグ、最大 8 個) (#96)
const tags = ref<string[]>([])
// #127 スレッドの続き (2 件目以降。文字だけ)
const followUps = ref<{ id: number; text: string }[]>([])
let followUpSeq = 0
function addFollowUp() {
  if (sending.value) return
  if (followUps.value.length < MAX_FOLLOW_UPS) followUps.value.push({ id: ++followUpSeq, text: '' })
}
/** 続きを削除し、フォーカスを前の入力欄 (なければ本文) に移す */
async function removeFollowUp(i: number) {
  if (sending.value) return
  followUps.value.splice(i, 1)
  await nextTick()
  const fields = document.querySelectorAll<HTMLTextAreaElement>('.compose__followup textarea')
  ;(fields[i - 1] ?? document.getElementById(textareaId))?.focus()
}
/** 実際に送る続き (機能がオフのときは送らない) */
// 途中から続けているときは、機能をオフにしても残りを送る (黙って捨てない)
const sendingFollowUps = computed(() => (settings.features.threadCompose || continueFrom.value ? followUpTexts(followUps.value) : []))
// 途中で失敗したときの続きの位置と、投稿できた件数 (もう一度押すと続きから投稿する)
const continueFrom = ref<ThreadPosition | null>(null)
const postedCount = ref(0)
/** 途中まで投稿したアカウント。続きは同じアカウントでないと投稿しない (#106) */
const continueDid = ref<string | null>(null)
const continueAccount = computed(() => accounts.accounts.find((a) => a.did === continueDid.value) ?? null)
const continueMismatch = computed(() => Boolean(continueFrom.value) && continueDid.value !== posterDid.value)
// #195 スレッドの連番。途中から続けるときも通しの番号にする (投稿済みの件数 + 位置 / 投稿済み + 残り)
const numberThread = ref(false)
const numbering = computed(() => numberThread.value && (sendingFollowUps.value.length > 0 || Boolean(continueFrom.value)))
// 途中で失敗したときは、最初に送った時点の全体の件数を保つ (投稿済みの番号と合わせる)
const fixedTotal = ref<number | null>(null)
const numbers = computed(() =>
  threadNumbers(postedCount.value, settings.features.threadCompose || continueFrom.value ? followUps.value : [], fixedTotal.value),
)
const threadTotal = computed(() => numbers.value.total)
/** 続きの i 番目 (入力欄の順) の番号。空の続きは送らないので数えない */
function followUpPosition(i: number): number {
  return numbers.value.positions[i] ?? numbers.value.first
}
/** 1 件目に実際に送る本文 (連番を含む) */
const mainBody = computed(() =>
  numbering.value ? withThreadNumber(text.value.trim(), postedCount.value + 1, threadTotal.value) : text.value,
)
const partialReason = ref('')
const tagsOpen = ref(false)
const tagInput = ref('')
const tagError = ref<TagProblem | null>(null)
/** 入力中のタグを足す。足せなければ false (理由を表示する) */
function addTagFromInput(): boolean {
  if (!tagInput.value.trim()) return true
  const { tags: next, problem } = addTag(tags.value, tagInput.value)
  tagError.value = problem
  if (problem) return false
  tags.value = next
  tagInput.value = ''
  return true
}
/** Enter でタグを足す (日本語入力の変換確定の Enter では足さない) */
function onTagEnter(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  addTagFromInput()
}
// 下書き (サーバ保存)
const draftId = ref<string | undefined>(undefined)
/** 開いた下書きのアカウント (下書きはアカウントごとにサーバに保存される) */
let draftOwner: string | null = null
const drafts = ref<DraftView[]>([])
const draftsOpen = ref(false)
const draftsLoading = ref(false)
const savingDraft = ref(false)

async function openDrafts() {
  draftsOpen.value = true
  draftsLoading.value = true
  try {
    drafts.value = await listDrafts()
  } catch (e) {
    catchError(e)
  } finally {
    draftsLoading.value = false
  }
}

function draftTitle(d: DraftView) {
  const first = d.draft.posts[0]?.text ?? ''
  return first.length > 60 ? `${first.slice(0, 60)}…` : first || '—'
}

function loadDraft(d: DraftView) {
  const content = fromDraft(d.draft)
  text.value = content.text
  langs.value = content.langs.slice(0, 3)
  interaction.value = content.interaction
  draftId.value = d.id
  draftOwner = accounts.activeDid
  draftsOpen.value = false
}

async function removeDraft(d: DraftView) {
  try {
    await deleteDraft(d.id)
    drafts.value = drafts.value.filter((x) => x.id !== d.id)
    if (draftId.value === d.id) draftId.value = undefined
    toast.success(t('drafts.deleted'))
  } catch (e) {
    catchError(e)
  }
}

async function saveAsDraft() {
  savingDraft.value = true
  // 別のアカウントで開いた下書きは上書きせず、表示中のアカウントに新しく保存する
  if (draftOwner !== accounts.activeDid) draftId.value = undefined
  draftOwner = accounts.activeDid
  try {
    draftId.value = await saveDraft({ text: text.value, langs: langs.value, interaction: interaction.value }, draftId.value)
    toast.success(t('drafts.saved'))
  } catch (e) {
    catchError(e)
  } finally {
    savingDraft.value = false
  }
}

// ---- 予約投稿 (本文と設定のみ。この端末に保存し、タブを開いている間に投稿する) ----
const scheduled = useScheduledPosts(computed(() => accounts.activeDid))
const scheduleOpen = ref(false)
const scheduleAt = ref('')
const scheduleMin = ref('')
const scheduleProblem = computed(() => {
  if (scheduled.list.value.length >= MAX_SCHEDULED) return 'full'
  return checkScheduleTime(parseLocalDateTime(scheduleAt.value))
})

function openSchedule() {
  const now = new Date()
  scheduleMin.value = toLocalDateTime(new Date(now.getTime() + 2 * 60_000))
  // 初期値は 1 時間後のちょうどの時刻
  if (!scheduleAt.value) {
    const next = new Date(now.getTime() + 60 * 60_000)
    next.setMinutes(0, 0, 0)
    if (next.getTime() < now.getTime() + 5 * 60_000) next.setHours(next.getHours() + 1)
    scheduleAt.value = toLocalDateTime(next)
  }
  scheduleOpen.value = true
}

const canSchedule = computed(
  () =>
    mode === 'post' &&
    !sending.value &&
    remaining.value >= 0 &&
    langs.value.length <= 3 &&
    text.value.trim().length > 0 &&
    !images.value.length &&
    !video.value &&
    !sendingFollowUps.value.length &&
    !continueFrom.value &&
    !scheduleProblem.value &&
    !postingAsOther.value &&
    Boolean(accounts.activeDid),
)

function submitSchedule() {
  if (!canSchedule.value || !accounts.activeDid || postingAsOther.value) return
  const at = parseLocalDateTime(scheduleAt.value)
  try {
    scheduled.add({
      did: accounts.activeDid,
      text: text.value.trim(),
      langs: langs.value,
      interaction: { ...interaction.value, rules: [...interaction.value.rules] },
      scheduledAt: at.toISOString(),
    })
  } catch (e) {
    catchError(e)
    return
  }
  toast.success(t('composePlus.scheduled', { date: formatScheduleDate(at, locale.value) }))
  scheduleOpen.value = false
  text.value = ''
  scheduleAt.value = ''
}

function cancelScheduled(id: string) {
  try {
    scheduled.remove(id)
    toast.success(t('composePlus.scheduledCanceled'))
  } catch (e) {
    catchError(e)
  }
}

const title = computed(() => t(`compose.title.${mode}`))
const graphemes = computed(() => new RichText({ text: mainBody.value }).graphemeLength)
const remaining = computed(() => MAX_GRAPHEMES - graphemes.value)
const remainingOf = (body: string, i?: number) =>
  MAX_GRAPHEMES -
  new RichText({
    text: numbering.value && i !== undefined && body.trim() ? withThreadNumber(body.trim(), followUpPosition(i), threadTotal.value) : body,
  }).graphemeLength
// lexicon 上 langs は最大 3 件。超えていると PDS に拒否されるため送信させない
const canSend = computed(
  () =>
    !sending.value &&
    remaining.value >= 0 &&
    langs.value.length <= 3 &&
    (text.value.trim().length > 0 || images.value.length > 0 || Boolean(video.value)) &&
    // 付けたあとに設定で上限が下がったときは送らない (#95)
    images.value.length <= maxImages.value &&
    followUps.value.every((f, i) => remainingOf(f.text, i) >= 0) &&
    // 連番つきで途中から続けるときは、空の続きがあると番号が合わなくなるので送らない
    !(continueFrom.value && numberThread.value && followUps.value.some((f) => !f.text.trim())) &&
    (!video.value || (Boolean(video.value.blob) && video.value.did === posterDid.value)) &&
    !accountLoading.value &&
    posterSignedIn.value &&
    !continueMismatch.value &&
    (mode === 'post' || (Boolean(target.value) && targetFor.value === posterDid.value && !targetIssue.value)),
)

const { open, onChange } = useFileDialog({ accept: 'image/*', multiple: true, reset: true })
onChange((files) => addImageFiles(Array.from(files ?? [])))

/** 付けられる画像か。SVG は画像として送れないので除く (#184) */
const isAttachableImage = (f: File) => f.type.startsWith('image/') && f.type !== 'image/svg+xml'

/** 画像を足す (ファイルの選択・貼り付け・ドロップで共通)。上限を超えた分と画像以外は足さず、そのことを知らせる */
function addImageFiles(files: File[]) {
  // 送信中は足さない (送る内容と画面が食い違わないように)
  if (sending.value) return
  if (video.value) {
    if (files.some(isAttachableImage)) toast.error(t('composeImages.notWithVideo'))
    return
  }
  let skipped = 0
  for (const file of files) {
    if (!isAttachableImage(file)) continue
    if (images.value.length >= maxImages.value) {
      skipped++
      continue
    }
    images.value.push({ file, url: URL.createObjectURL(file), alt: '' })
    if (settings.features.altFromMetadata) suggestAlt(images.value[images.value.length - 1])
  }
  if (skipped) toast.error(t('composeImages.tooMany', { n: maxImages.value }))
}

// #184 画像の貼り付け・ドラッグ&ドロップ
const dragging = ref(false)
let dragDepth = 0
const hasFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes('Files'))
const imageFilesOf = (list: DataTransfer | null) => Array.from(list?.files ?? []).filter(isAttachableImage)
function onPaste(e: ClipboardEvent) {
  // 送信中は受け取らない (入力欄は読み取り専用にしている)
  if (sending.value) return
  const files = imageFilesOf(e.clipboardData)
  // 文字と画像の両方があるときは文字を優先する (Office などは文字と一緒に画像も入れるため)。
  // ただし文字がファイル名だけ (Finder などでファイルをコピーした場合) なら画像として付ける
  const plain = e.clipboardData?.getData('text/plain').trim() ?? ''
  const onlyNames = files.length > 0 && plain.split(/\r?\n/).every((l) => files.some((f) => f.name === l.trim()))
  if (plain && !onlyNames) return
  if (!files.length) return
  e.preventDefault()
  addImageFiles(files)
}
function onDragEnter(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth++
  dragging.value = true
}
function onDragOver(e: DragEvent) {
  // ファイルなら種類に関係なく受け止める (ブラウザがファイルを開いて書きかけが消えないように)
  if (hasFiles(e)) e.preventDefault()
}
function onDragLeave(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) dragging.value = false
}
function onDrop(e: DragEvent) {
  dragDepth = 0
  dragging.value = false
  if (!hasFiles(e)) return
  e.preventDefault()
  if (sending.value) {
    toast.error(t('composeImages.busy'))
    return
  }
  const files = imageFilesOf(e.dataTransfer)
  if (!files.length) {
    toast.error(t('composeImages.dropImagesOnly'))
    return
  }
  addImageFiles(files)
}

/** 画像の順番を入れ替える (#184)。キーボードでも操作できるようボタンで行い、動かした画像のボタンにフォーカスを残す */
async function moveImage(index: number, delta: -1 | 1) {
  if (sending.value) return
  const to = index + delta
  if (to < 0 || to >= images.value.length) return
  const list = [...images.value]
  const [img] = list.splice(index, 1)
  list.splice(to, 0, img!)
  images.value = list
  await nextTick()
  const buttons = document.querySelectorAll<HTMLButtonElement>(`.compose__image[data-image-index="${to}"] .compose__image-move button`)
  const same = buttons[delta < 0 ? 0 : 1]
  ;(same && !same.disabled ? same : buttons[delta < 0 ? 1 : 0])?.focus()
}

/**
 * 画像の埋め込み情報 (Exif・XMP・PNG のテキスト) の説明文を、ALT の候補として示す (#108)。
 * 埋め込み情報には撮影場所などの本人が意図しない内容もあり得るため、公開される ALT には自動で入れない。
 */
async function suggestAlt(img: DraftImage) {
  const description = await descriptionFromFile(img.file)
  const current = images.value.find((i) => i.url === img.url)
  if (!description || !current) return
  current.altSuggestion = description
}
const openFiles = () => open()

function removeImage(index: number) {
  if (sending.value) return
  URL.revokeObjectURL(images.value[index].url)
  images.value.splice(index, 1)
}

// ---- 動画 (画像とは同時に付けられない。1 本まで) ----
interface DraftVideo {
  file: File
  url: string
  alt: string
  gif: boolean
  aspectRatio: { width: number; height: number } | null
  phase: UploadPhase
  percent: number | null
  blob: BlobRef | null
  error: string | null
  abort: AbortController
  /** 送ったアカウント (動画はアカウントのリポジトリに入るので、別のアカウントでは使えない) */
  did: string | null
}
const video = ref<DraftVideo | null>(null)
const videoStatusText = computed(() => {
  const v = video.value
  if (!v) return ''
  if (v.phase === 'uploading') return t('composePlus.videoUploading', { n: v.percent ?? 0 })
  return v.percent === null ? t('composePlus.videoProcessing') : t('composePlus.videoProcessingPercent', { n: v.percent })
})

const videoDialog = useFileDialog({ accept: VIDEO_TYPES.join(','), multiple: false, reset: true })
videoDialog.onChange((files) => {
  const file = files?.[0]
  if (file) addVideo(file)
})
const openVideo = () => videoDialog.open()

/** 投稿するアカウントの PDS の URL (動画サービス用のトークンの aud に使う) */
async function myPdsUrl(agent: Agent): Promise<string> {
  try {
    return await resolvePds(agent.assertDid)
  } catch {
    if (agent instanceof AtpAgent) return (agent.pdsUrl ?? agent.serviceUrl).href
    return accounts.accounts.find((a) => a.did === agent.did)?.service ?? 'https://bsky.social'
  }
}

async function addVideo(file: File) {
  if (images.value.length) {
    toast.error(t('composePlus.mediaExclusive'))
    return
  }
  const gif = isGif(file.type)
  let meta: { duration: number | null; width: number; height: number } | null = null
  try {
    meta = await readVideoMeta(file)
  } catch {
    // MOV など、このブラウザで読めない形式でも動画サービスは変換できるので続ける
    if (gif) {
      toast.error(t('composePlus.videoProblem.unreadable'))
      return
    }
  }
  const problem = checkVideo({ type: file.type, size: file.size, duration: meta?.duration ?? null })
  if (problem) {
    toast.error(t(`composePlus.videoProblem.${problem}`))
    return
  }
  const v: DraftVideo = {
    file,
    url: URL.createObjectURL(file),
    alt: '',
    gif,
    aspectRatio: meta && meta.width > 0 && meta.height > 0 ? { width: meta.width, height: meta.height } : null,
    phase: 'uploading',
    percent: 0,
    blob: null,
    error: null,
    abort: new AbortController(),
    did: posterDid.value,
  }
  video.value = v
  // 公式アプリと同じく、選んだ時点で送信・変換を始める (投稿ボタンは処理が終わってから押せる)
  try {
    if (!v.did) throw new Error('Not logged in')
    const agent = await agentFor(v.did)
    const pdsUrl = await myPdsUrl(agent)
    const blob = await uploadVideo(agent, file, {
      pdsUrl,
      signal: v.abort.signal,
      onProgress: (phase, percent) => {
        if (video.value?.file !== file) return
        video.value.phase = phase
        video.value.percent = percent
      },
    })
    if (video.value?.file === file) video.value.blob = blob
  } catch (e) {
    if (video.value?.file !== file || (e instanceof DOMException && e.name === 'AbortError')) return
    const message = e instanceof Error ? e.message : String(e)
    video.value.error =
      e instanceof VideoUploadError && e.reason === 'limit'
        ? t('composePlus.videoLimit', { message })
        : t('composePlus.videoFailed', { message })
  }
}

function removeVideo() {
  const v = video.value
  if (!v) return
  v.abort.abort()
  URL.revokeObjectURL(v.url)
  video.value = null
}

// 画面を離れたらプレビュー用の Object URL を解放する
// 送信中に画面を離れたかどうか (離れたあと送り終えても、開き直した投稿画面を動かさない)
let alive = true
onBeforeUnmount(() => {
  alive = false
  images.value.forEach((img) => URL.revokeObjectURL(img.url))
  removeVideo()
})

onMounted(() => {
  if (mode === 'post') return
  loadForAccount(posterDid.value, { defaults: false })
})

/** 画像を送る。送り始めた時点の画像 (list) を順に送る (送信中に画面が変わっても食い違わないように) */
async function uploadImages(agent: Agent, list: DraftImage[]) {
  const result = []
  for (const img of list) {
    const { blob, aspectRatio } = await prepareImage(img.file, { keepOriginal: settings.features.keepOriginalImage })
    const { data } = await agent.uploadBlob(blob, { encoding: blob.type })
    result.push({ image: data.blob, alt: img.alt ?? '', aspectRatio })
  }
  return result
}

async function send() {
  if (!canSend.value) return
  // 入力途中のタグも付ける (付けられないときは送らずに理由を表示する)
  if (settings.features.postTags && !addTagFromInput()) return
  const did = posterDid.value
  if (!did) return
  sending.value = true
  // 送信中に表示中のアカウントが切り替わっても、送り始めたアカウントのまま投稿する (続きの投稿も同じアカウントにする)
  if (settings.features.composeAsAccount && !postAsDid.value) postAsDid.value = did
  try {
    const agent = await agentFor(did)
    // 送り始めた時点の内容で送る (送信中は入力を止めているが、念のため写しを使う)
    const imageList = [...images.value]
    const parentPost = target.value
    const gate: InteractionSettings = { ...interaction.value, rules: [...interaction.value.rules] }
    const texts = sendingFollowUps.value
    // 連番は送る時点の件数で決める (#195)
    const total = threadTotal.value
    const start = postedCount.value + 1
    const useNumbers = numbering.value
    const positions = numbers.value.positions.filter((p): p is number => p !== null)
    const rt = new RichText({ text: useNumbers ? withThreadNumber(text.value.trim(), start, total) : text.value.trim() })
    // メンションのハンドルを DID に解決し、URL・ハッシュタグと合わせて facets を生成する
    await rt.detectFacets(agent)

    const record: Partial<PostRecord> & Pick<PostRecord, 'text'> = {
      text: rt.text,
      facets: rt.facets,
      langs: langs.value.length ? langs.value : undefined,
    }

    const v = video.value
    const media: $Typed<AppBskyEmbedImages.Main> | $Typed<AppBskyEmbedGallery.Main> | $Typed<AppBskyEmbedVideo.Main> | null = v?.blob
      ? buildVideoEmbed({ blob: v.blob, alt: v.alt, aspectRatio: v.aspectRatio, gif: v.gif })
      : images.value.length
        ? imageEmbedOf(await uploadImages(agent, imageList))
        : null

    if (continueFrom.value) {
      // 前回の途中から続ける (#127)。引用は 1 件目で済んでいるので付けない
      record.reply = { root: { ...continueFrom.value.root }, parent: { ...continueFrom.value.parent } }
    } else if (mode === 'reply' && parentPost) {
      const parent = { uri: parentPost.uri, cid: parentPost.cid }
      // root は親投稿の reply.root (親がスレッドの起点ならば親自身)
      const root = recordOf(parentPost)?.reply?.root ?? parent
      record.reply = { root: { uri: root.uri, cid: root.cid }, parent }
    }

    if (mode === 'quote' && parentPost && !continueFrom.value) {
      const quoted = { uri: parentPost.uri, cid: parentPost.cid }
      record.embed = media
        ? { $type: 'app.bsky.embed.recordWithMedia' as const, record: { $type: 'app.bsky.embed.record' as const, record: quoted }, media }
        : { $type: 'app.bsky.embed.record' as const, record: quoted }
    } else if (media) {
      record.embed = media
    }
    const selfLabels = settings.features.composeLabels ? buildSelfLabels(contentLabels.value, Boolean(media)) : undefined
    if (selfLabels) record.labels = selfLabels
    if (settings.features.postTags && tags.value.length) record.tags = [...tags.value]

    const created = await agent.post(record)
    // 返信・引用の制限 (threadgate / postgate) を設定する。
    // 投稿自体は完了しているため、失敗しても画面を閉じる (再送信による二重投稿を防ぐ)
    try {
      await applyInteractionSettings(agent, created.uri, gate, { isRoot: mode !== 'reply' && !continueFrom.value })
    } catch {
      toast.error(t('compose.gateFailed'))
    }
    // #127 続きを前の投稿への返信として順に投稿する
    let followUpGateFailed = false
    if (texts.length) {
      const first = { uri: created.uri, cid: created.cid }
      const result = await postFollowUps(texts, { root: record.reply?.root ?? first, parent: first }, async (body, reply, index) => {
        const r = new RichText({ text: useNumbers ? withThreadNumber(body, positions[index] ?? start + 1 + index, total) : body })
        await r.detectFacets(agent)
        const c = await agent.post({ text: r.text, facets: r.facets, langs: record.langs, reply })
        // 引用の制限は続きにも付ける (返信の制限はスレッドの起点だけ)
        await applyInteractionSettings(agent, c.uri, gate, { isRoot: false }).catch(() => (followUpGateFailed = true))
        return { uri: c.uri, cid: c.cid }
      })
      if (result.failedAt !== null) {
        // 投稿できた分は戻さず、残りを画面に残して続きから投稿できるようにする (二重投稿を防ぐ)
        if (followUpGateFailed) toast.error(t('compose.gateFailed'))
        const err = asError(result.error)
        partialReason.value = err.response?.data?.message ?? err.message ?? ''
        if (useNumbers) fixedTotal.value = total
        notifyPosted()
        const rest = texts.slice(result.failedAt)
        postedCount.value += 1 + result.posted.length
        continueFrom.value = result.position
        continueDid.value = did
        text.value = rest[0] ?? ''
        followUps.value = rest.slice(1).map((body) => ({ id: ++followUpSeq, text: body }))
        images.value.forEach((img) => URL.revokeObjectURL(img.url))
        images.value = []
        removeVideo()
        tags.value = []
        await discardUsedDraft(did)
        return
      }
    }
    if (followUpGateFailed) toast.error(t('compose.gateFailed'))
    // 下書きから投稿した場合は下書きを削除する (失敗しても投稿は完了しているので無視)
    await discardUsedDraft(did)
    images.value.forEach((img) => URL.revokeObjectURL(img.url))
    removeVideo()
    notifyPosted()
    toast.success(
      did === accounts.activeDid ? t('compose.sent') : t('multiAccount.compose.sentAs', { handle: posterAccount.value?.handle ?? did }),
    )
    // 送信中にほかの画面へ移ったときは、送り終えても画面を動かさない
    if (!alive) return
    if (window.history.state?.back) router.back()
    else router.push({ name: 'home' })
  } catch (e) {
    reportError(e)
  } finally {
    sending.value = false
  }
}

/**
 * 投稿に使った下書きを削除する (失敗しても投稿は完了しているので無視)。
 * 下書きのアカウントと投稿したアカウントが違うときは、別のアカウントの下書きなので消さずに残す (#106)
 */
async function discardUsedDraft(postedDid: string) {
  const id = draftId.value
  const owner = draftOwner
  draftId.value = undefined
  draftOwner = null
  if (!id || owner !== postedDid) return
  await agentFor(owner)
    .then((agent) => deleteDraft(id, agent))
    .catch(() => undefined)
}
</script>

<style scoped>
.compose__followup {
  margin-top: 12px;
}

.compose__followup-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.compose__target {
  opacity: 0.9;
  pointer-events: none;
}

.compose {
  display: flex;
  gap: 12px;
  padding: 16px;
}

.compose__main {
  flex: 1;
  min-width: 0;
}

.compose__images {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.compose__image {
  position: relative;
  margin: 0;
  min-width: 0;
}

.compose__image img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 8px;
  display: block;
}

.compose__image-remove {
  position: absolute;
  top: 4px;
  right: 4px;
}

.compose__image-move {
  position: absolute;
  top: 4px;
  left: 4px;
  display: flex;
  gap: 4px;
}

.compose__main--drop {
  outline: 2px dashed var(--dads-focus);
  outline-offset: 4px;
  border-radius: 8px;
}

.compose__alt-source {
  margin: 2px 0 0;
  color: var(--dads-text-sub);
}

.compose__alt-suggestion {
  margin-top: 4px;
  min-width: 0;
}

.compose__alt-use {
  max-width: 100%;
  height: auto !important;
  min-height: 32px;
  padding-block: 4px;
  white-space: normal;
  text-align: start;
}

.compose__alt-use :deep(.v-btn__content) {
  white-space: normal;
  overflow-wrap: anywhere;
}

.compose__alt-suggestion-label {
  margin: 0;
  color: var(--dads-text-sub);
}

.compose__alt-suggestion-text {
  margin: 2px 0 4px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.compose__video {
  margin-top: 12px;
}

.compose__video-preview {
  position: relative;
  max-width: 100%;
  border-radius: 8px;
  overflow: hidden;
  background: #000;
}

.compose__video-preview video,
.compose__video-preview img {
  display: block;
  width: 100%;
  max-height: 360px;
  object-fit: contain;
}

.compose__video-status {
  margin-top: 4px;
  font-size: var(--font-size-14);
}

.compose__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.compose__langs {
  flex: 1 1 180px;
  min-width: 0;
}

.compose__options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 8px;
}

.compose__tags {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 12px;
}

.compose__tag-input {
  flex: 1 1 auto;
  min-width: 0;
}

.compose__tag-add {
  flex-shrink: 0;
  height: 40px !important;
}

.compose__tag-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}

.compose__tag-chips .v-chip {
  max-width: 100%;
}

.compose__hint {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  margin: 8px 0 0;
  color: var(--dads-text-sub);
}

.compose__hint .v-icon {
  margin-top: 3px;
}

/* 選んだラベルの名前が長くても、狭い画面ではみ出さないよう省略する */
.compose__label-btn {
  max-width: 100%;
}

.compose__label-btn :deep(.v-btn__content) {
  min-width: 0;
}

.compose__label-option {
  display: flex;
  flex-direction: column;
  padding: 4px 0;
}

.compose__counter {
  min-width: 3ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
