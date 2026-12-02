<template>
  <article
    v-if="!(hideFiltered && listUi.filter)"
    class="post-item"
    :class="{ 'post-item--main': main, 'post-item--clickable': !main, 'post-item--thread-line': threadLine }"
    :aria-labelledby="`post-${uid}-author`"
    @click="openThread"
  >
    <div v-if="reasonLabel || replyLabel" class="post-item__context">
      <template v-if="reasonLabel">
        <v-icon :icon="reasonIcon" size="16" />
        <span>{{ reasonLabel }}</span>
      </template>
      <template v-else>
        <v-icon icon="mdi-reply" size="16" />
        <span>{{ replyLabel }}</span>
      </template>
    </div>

    <div class="post-item__row">
      <div class="post-item__avatar">
        <UserAvatar :profile="post.author" :size="main ? 48 : 42" />
      </div>
      <div class="post-item__body">
        <header class="post-item__header">
          <router-link :id="`post-${uid}-author`" :to="profileRoute(post.author.handle)" class="post-item__name" @click.stop>
            <span class="post-item__display-name font-weight-bold text-truncate">{{ authorName }}</span>
            <VerifiedBadge :verification="post.author.verification" :size="14" />
            <span class="post-item__handle text-truncate">@{{ post.author.handle }}</span>
          </router-link>
          <router-link :to="threadRoute(post.uri)" class="post-item__time" :title="formatFullDate(createdAt, locale)" @click.stop>
            <time :datetime="createdAt">{{ formatDate(createdAt, locale) }}</time>
          </router-link>
        </header>

        <div v-if="labelChips.length" class="post-item__labels">
          <v-chip v-for="chip in labelChips" :key="chip" size="x-small" variant="outlined" prepend-icon="mdi-information-outline">{{
            chip
          }}</v-chip>
        </div>
        <div v-if="selfLabelNames.length" class="post-item__labels">
          <span class="sr-only">{{ $t('displayPlus.selfLabel.title') }}</span>
          <v-chip
            v-for="name in selfLabelNames"
            :key="name"
            size="x-small"
            variant="tonal"
            prepend-icon="mdi-tag-outline"
            :title="$t('displayPlus.selfLabel.title')"
            >{{ name }}</v-chip
          >
        </div>

        <ContentWarning :ui="main ? viewUi : listUi" :allow-filter="!hideFiltered">
          <RichTextView
            v-if="record?.text"
            :text="record.text"
            :facets="record.facets"
            :lang="record.langs?.[0]"
            :class="{ 'text-body-large': main }"
          />
          <div v-if="translated" class="post-item__translation">
            <span class="text-medium-emphasis text-body-small"><v-icon icon="mdi-translate" size="14" /> {{ $t('post.translated') }}</span>
            <p>{{ translated }}</p>
          </div>
          <PostEmbed v-if="post.embed" :embed="post.embed" :media-ui="mediaUi" />
          <div v-if="tags.length" class="post-item__tags" role="group" :aria-label="$t('smallPost.tags.title')">
            <router-link v-for="tag in tags" :key="tag" :to="{ name: 'search', query: { q: `#${tag}` } }" class="post-item__tag"
              >#{{ tag }}</router-link
            >
          </div>
        </ContentWarning>

        <div v-if="main" class="post-item__meta text-medium-emphasis">
          <time :datetime="createdAt">{{ formatFullDate(createdAt, locale) }}</time>
          <span v-if="record?.langs?.length"> · {{ record.langs.join(', ') }}</span>
        </div>

        <PostActions
          :post="post"
          :author-actions="authorActions"
          @deleted="$emit('deleted', $event)"
          @translate="doTranslate"
          @author-hidden="$emit('authorHidden', $event)"
        />
        <!-- 投稿の下に足す表示 (非公開のブックマークのフォルダ・メモ #219 など) -->
        <slot name="footer" />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import UserAvatar from '@/components/common/UserAvatar.vue'
import VerifiedBadge from '@/components/common/VerifiedBadge.vue'
import RichTextView from './RichTextView.vue'
import PostEmbed from './PostEmbed.vue'
import PostActions from './PostActions.vue'
import ContentWarning from './ContentWarning.vue'
import { postModeration, uiOf, describeCause } from '@/lib/moderation'
import { formatDate, formatFullDate } from '@/lib/format'
import { profileRoute, threadRoute } from '@/lib/uri'
import { translate } from '@/lib/translate'
import { useCatchError } from '@/common/catchError'
import { recordOf } from '@/lib/post'
import { selfLabelKey, selfLabelValues } from '@/lib/selfLabels'
import { postTags } from '@/lib/postTags'
import { useSettingsStore } from '@/stores/settings'
import { AppBskyFeedDefs } from '@atproto/api'
import type { FeedViewPost, PostView } from '@/types'

const props = defineProps<{
  post: PostView
  /** app.bsky.feed.defs#reasonRepost / #reasonPin */
  reason?: FeedViewPost['reason'] | null
  /** 返信先の投稿 */
  parent?: PostView | null
  /** スレッド表示の中心となる投稿 */
  main?: boolean
  /** contentList で filter 判定の投稿を表示しない (フィード一覧) */
  hideFiltered?: boolean
  threadLine?: boolean
  /** スレッド表示内 (返信先ラベルを出さない) */
  inThread?: boolean
  /** 投稿のメニューに投稿者のミュート・ブロックを出す (通知 #109) */
  authorActions?: boolean
}>()
defineEmits<{ deleted: [uri: string]; authorHidden: [did: string] }>()

const uid = useId()
const router = useRouter()
const { t, locale } = useI18n()
const { catchError } = useCatchError()
const settings = useSettingsStore()
const translated = ref('')

const decision = computed(() => postModeration(props.post))
const listUi = computed(() => uiOf(decision.value, 'contentList'))
const viewUi = computed(() => uiOf(decision.value, 'contentView'))
const mediaUi = computed(() => uiOf(decision.value, 'contentMedia'))
const labelChips = computed(() => {
  const ui = props.main ? viewUi.value : listUi.value
  return [...new Set([...ui.alerts, ...ui.informs].map((c) => describeCause(c, t, locale.value)))]
})

// 投稿者が付けたラベル (自己ラベル) はモデレーションの設定に関わらず表示する (#78)
const selfLabelNames = computed(() => {
  if (!settings.features.selfLabels) return []
  const names = selfLabelValues(props.post).map((v) => {
    const key = selfLabelKey(v)
    return key ? t(key) : v
  })
  return [...new Set(names)].filter((n) => !labelChips.value.includes(n))
})

const record = computed(() => recordOf(props.post))
// 投稿タグ (本文の外に付けたタグ) (#96)
const tags = computed(() => (settings.features.postTags ? postTags(props.post.record) : []))
const createdAt = computed(() => record.value?.createdAt ?? props.post.indexedAt)
const authorName = computed(() => props.post.author.displayName || props.post.author.handle)

const reasonIcon = computed(() => (AppBskyFeedDefs.isReasonPin(props.reason) ? 'mdi-pin-outline' : 'mdi-repeat'))
const reasonLabel = computed(() => {
  const r = props.reason
  if (AppBskyFeedDefs.isReasonRepost(r)) {
    return t('post.repostedBy', { name: r.by.displayName || r.by.handle })
  }
  if (AppBskyFeedDefs.isReasonPin(r)) {
    return t('post.pinned')
  }
  return ''
})
const replyLabel = computed(() => {
  if (props.parent?.author) {
    return t('post.replyTo', { name: props.parent.author.displayName || props.parent.author.handle })
  }
  if (record.value?.reply && !props.main && !props.inThread) {
    return t('post.replyToUnknown')
  }
  return ''
})

function openThread(event: MouseEvent) {
  if (props.main) return
  // テキスト選択中やリンク・ボタン操作ではスレッドに遷移しない
  if (window.getSelection()?.toString()) return
  if ((event.target as Element | null)?.closest('a, button, video, [role="button"]')) return
  router.push(threadRoute(props.post.uri))
}

async function doTranslate() {
  try {
    translated.value = await translate(record.value?.text ?? '')
  } catch (e) {
    catchError(e)
  }
}
</script>

<style scoped>
.post-item {
  padding: 12px 16px 4px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.post-item--clickable {
  cursor: pointer;
}

.post-item--clickable:hover {
  background: rgb(var(--v-theme-on-surface), 0.03);
}

.post-item--thread-line {
  border-bottom: none;
}

.post-item--thread-line .post-item__avatar::after {
  content: '';
  display: block;
  width: 2px;
  margin: 4px auto 0;
  height: calc(100% - 46px);
  background: rgb(var(--v-border-color), 0.3);
}

.post-item__context {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 4px 30px;
  font-size: 0.8125rem;
  opacity: 0.8;
}

.post-item__row {
  display: flex;
  gap: 12px;
}

.post-item__avatar {
  flex-shrink: 0;
}

.post-item__body {
  flex: 1;
  min-width: 0;
}

.post-item__header {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.post-item__name {
  display: flex;
  gap: 6px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
  flex: 1;
}

.post-item__name:hover .font-weight-bold {
  text-decoration: underline;
}

.post-item__display-name {
  flex: 0 1 auto;
  max-width: 75%;
}

.post-item__handle {
  flex: 1 1 0;
  min-width: 0;
}

.post-item__handle,
.post-item__time {
  opacity: 0.75;
  font-size: 0.875rem;
}

.post-item__time {
  flex-shrink: 0;
  color: inherit;
  text-decoration: none;
}

.post-item__time:hover {
  text-decoration: underline;
}

.post-item__labels {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 4px 0;
}

.post-item__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}

.post-item__tag {
  max-width: 100%;
  padding: 0 8px;
  border: 1px solid var(--dads-border);
  border-radius: 999px;
  font-size: var(--font-size-14);
  line-height: 1.6;
  overflow-wrap: anywhere;
  text-decoration: none;
}

.post-item__tag:hover {
  text-decoration: underline;
}

.post-item__translation {
  margin-top: 8px;
  padding: 8px 12px;
  border-left: 3px solid rgb(var(--v-border-color), 0.4);
  white-space: pre-wrap;
}

.post-item__meta {
  margin-top: 8px;
  font-size: 0.875rem;
}
</style>
