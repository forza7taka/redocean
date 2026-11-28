<template>
  <div v-if="embed" class="post-embed" @click.stop>
    <!-- 画像 / ギャラリー / 動画 / 外部リンク (メディア) -->
    <ContentWarning v-if="media" :ui="mediaUi">
      <ImageGrid v-if="media.kind === 'images'" :images="media.images" />
      <VideoPlayer v-else-if="media.kind === 'video'" :video="media.video" />
      <a
        v-else-if="media.kind === 'external' && externalHref"
        :href="externalHref"
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        class="external-card"
      >
        <img v-if="media.external.thumb" :src="media.external.thumb" alt="" loading="lazy" class="external-card__thumb" />
        <span class="external-card__body">
          <span class="external-card__title">{{ media.external.title || externalHost }}</span>
          <span v-if="media.external.description" class="external-card__desc">{{ media.external.description }}</span>
          <span v-if="details" class="external-card__details">
            <span v-if="details.source" class="external-card__source">
              <img v-if="details.sourceIcon" :src="details.sourceIcon" alt="" loading="lazy" class="external-card__icon" />
              <span class="text-truncate">{{ details.source }}</span>
            </span>
            <time v-if="details.publishedAt" :datetime="details.publishedAt">{{ formatPublishedDate(details.publishedAt, locale) }}</time>
            <span v-if="details.readingTime">{{ $t('smallPost.external.readingTime', { n: details.readingTime }) }}</span>
          </span>
          <span v-if="details?.authors.length" class="external-card__details">
            <span v-if="details.authors.some((a) => a.avatar)" class="external-card__avatars" aria-hidden="true">
              <img v-for="a in details.authors.filter((x) => x.avatar)" :key="a.did" :src="a.avatar ?? ''" alt="" loading="lazy" />
            </span>
            <span class="external-card__authors">{{
              details.moreAuthors
                ? $t('smallPost.external.byMore', { names: details.authors.map((a) => a.name).join(', '), n: details.moreAuthors })
                : $t('smallPost.external.by', { names: details.authors.map((a) => a.name).join(', ') })
            }}</span>
          </span>
          <span class="external-card__host"><v-icon icon="mdi-open-in-new" size="14" /> {{ externalHost }}</span>
        </span>
      </a>
    </ContentWarning>

    <!-- 引用 (record) -->
    <template v-if="record">
      <div v-if="record.kind === 'post'" class="quote-card">
        <ContentWarning :ui="quoteUi" :allow-filter="true">
          <!-- 本文中のリンクを入れ子の <a> にしないよう、カード全体はクリックで遷移させる -->
          <div class="quote-card__link" @click="openQuote($event, record.view.uri)">
            <router-link :to="threadRoute(record.view.uri)" class="quote-card__author" :aria-label="$t('post.openQuote')">
              <UserAvatar :profile="record.view.author" :size="20" :link="false" />
              <strong class="text-truncate">{{ record.view.author.displayName || record.view.author.handle }}</strong>
              <span class="text-medium-emphasis text-truncate">@{{ record.view.author.handle }}</span>
            </router-link>
            <RichTextView v-if="quoteRecord?.text" :text="quoteRecord.text" :facets="quoteRecord.facets" />
          </div>
          <PostEmbed
            v-if="depth < 1 && record.view.embeds?.length"
            :embed="record.view.embeds[0]"
            :media-ui="quoteMediaUi"
            :depth="depth + 1"
          />
        </ContentWarning>
      </div>
      <div v-else-if="record.kind === 'feed'" class="quote-card quote-card--row">
        <v-avatar rounded="lg" size="40" color="surface-variant">
          <v-img v-if="record.view.avatar" :src="record.view.avatar" alt="" cover />
          <v-icon v-else icon="mdi-rss" />
        </v-avatar>
        <div>
          <router-link :to="{ name: 'feed', params: { uri: record.view.uri } }" class="font-weight-bold">{{
            record.view.displayName
          }}</router-link>
          <div class="text-medium-emphasis text-body-small">{{ $t('feeds.by', { handle: record.view.creator?.handle }) }}</div>
        </div>
      </div>
      <div v-else-if="record.kind === 'list'" class="quote-card quote-card--row">
        <v-icon icon="mdi-format-list-bulleted" />
        <div>
          <router-link v-if="settings.features.lists" :to="listRoute(record.view)" class="font-weight-bold">{{
            record.view.name
          }}</router-link>
          <strong v-else>{{ record.view.name }}</strong>
          <div class="text-medium-emphasis text-body-small">
            {{ $t('post.listBy', { handle: record.view.creator?.handle }) }}
            <template v-if="record.view.listItemCount !== undefined && settings.features.listMemberCount">
              · {{ $t('post.listMembers', { n: record.view.listItemCount }) }}</template
            >
          </div>
        </div>
      </div>
      <StarterPackItem v-else-if="record.kind === 'starterPack'" :pack="record.view" compact />
      <div v-else-if="record.kind === 'other'" class="quote-card quote-card--muted">
        <v-icon icon="mdi-link-variant" size="18" /> {{ $t('post.unsupportedEmbed') }}
      </div>
      <div v-else class="quote-card quote-card--muted">
        <v-icon icon="mdi-eye-off-outline" size="18" />
        {{
          record.kind === 'blocked'
            ? $t('post.quoteBlocked')
            : record.kind === 'detached'
              ? $t('post.quoteDetached')
              : $t('post.quoteNotFound')
        }}
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  AppBskyEmbedExternal,
  AppBskyEmbedGallery,
  AppBskyEmbedImages,
  AppBskyEmbedRecord,
  AppBskyEmbedRecordWithMedia,
  AppBskyEmbedVideo,
  AppBskyFeedDefs,
  AppBskyGraphDefs,
} from '@atproto/api'
import type { $Typed } from '@atproto/api'
import ImageGrid from './ImageGrid.vue'
import VideoPlayer from './VideoPlayer.vue'
import RichTextView from './RichTextView.vue'
import ContentWarning from './ContentWarning.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import StarterPackItem from '@/components/common/StarterPackItem.vue'
import { postModeration, profileModeration, uiOf } from '@/lib/moderation'
import type { ModerationUILike } from '@/lib/moderation'
import { recordOf } from '@/lib/post'
import { useSettingsStore } from '@/stores/settings'
import { useRouter } from 'vue-router'
import { safeHttpUrl, threadRoute } from '@/lib/uri'
import { listRoute } from '@/lib/lists'
import { externalDetails, formatPublishedDate } from '@/lib/externalDetails'
import { useI18n } from 'vue-i18n'
import type { AnyProfileView, DisplayImage, PostView } from '@/types'

type EmbedView = NonNullable<PostView['embed']>

type Media =
  | { kind: 'images'; images: DisplayImage[] }
  | { kind: 'video'; video: AppBskyEmbedVideo.View }
  | { kind: 'external'; external: AppBskyEmbedExternal.ViewExternal }

type QuotedRecord =
  | { kind: 'post'; view: AppBskyEmbedRecord.ViewRecord }
  | { kind: 'feed'; view: AppBskyFeedDefs.GeneratorView }
  | { kind: 'list'; view: AppBskyGraphDefs.ListView }
  | { kind: 'starterPack'; view: AppBskyGraphDefs.StarterPackViewBasic }
  | { kind: 'notFound' | 'blocked' | 'detached' | 'other' }

const settings = useSettingsStore()
const { locale } = useI18n()
const props = withDefaults(
  defineProps<{
    embed?: EmbedView | { $type: string } | null
    /** 親投稿のメディア用モデレーション UI (contentMedia) */
    mediaUi?: ModerationUILike | null
    depth?: number
  }>(),
  { embed: null, mediaUi: null, depth: 0 },
)

function toMedia(view: { $type?: string } | null | undefined): Media | null {
  switch (view?.$type) {
    case 'app.bsky.embed.images#view':
      return { kind: 'images', images: (view as AppBskyEmbedImages.View).images }
    case 'app.bsky.embed.gallery#view':
      return {
        kind: 'images',
        images: (view as AppBskyEmbedGallery.View).items
          .filter((i): i is $Typed<AppBskyEmbedGallery.ViewImage> => i.$type === 'app.bsky.embed.gallery#viewImage')
          .map((i) => ({ thumb: i.thumbnail, fullsize: i.fullsize, alt: i.alt, aspectRatio: i.aspectRatio })),
      }
    case 'app.bsky.embed.video#view':
      return { kind: 'video', video: view as AppBskyEmbedVideo.View }
    case 'app.bsky.embed.external#view':
      return { kind: 'external', external: (view as AppBskyEmbedExternal.View).external }
    default:
      return null
  }
}

function toRecord(view: AppBskyEmbedRecord.View): QuotedRecord {
  const r = view.record
  if (AppBskyEmbedRecord.isViewRecord(r)) return { kind: 'post', view: r }
  if (AppBskyEmbedRecord.isViewNotFound(r)) return { kind: 'notFound' }
  if (AppBskyEmbedRecord.isViewBlocked(r)) return { kind: 'blocked' }
  if (AppBskyEmbedRecord.isViewDetached(r)) return { kind: 'detached' }
  if (AppBskyFeedDefs.isGeneratorView(r)) return { kind: 'feed', view: r }
  if (AppBskyGraphDefs.isListView(r)) return { kind: 'list', view: r }
  if (AppBskyGraphDefs.isStarterPackViewBasic(r)) return { kind: 'starterPack', view: r }
  return { kind: 'other' }
}

const media = computed<Media | null>(() => {
  const e = props.embed
  if (AppBskyEmbedRecordWithMedia.isView(e)) return toMedia(e.media)
  return toMedia(e)
})

const record = computed<QuotedRecord | null>(() => {
  const e = props.embed
  if (AppBskyEmbedRecord.isView(e)) return toRecord(e)
  if (AppBskyEmbedRecordWithMedia.isView(e)) return toRecord(e.record)
  return null
})

const externalHref = computed(() => (media.value?.kind === 'external' ? safeHttpUrl(media.value.external.uri) : null))
const externalHost = computed(() => {
  try {
    return externalHref.value ? new URL(externalHref.value).hostname : ''
  } catch {
    return ''
  }
})

// 記事リンクカードの詳細 (公開日・読了時間・配信元・書き手) (#113)
const details = computed(() =>
  settings.features.externalDetails && media.value?.kind === 'external'
    ? externalDetails(media.value.external, {
        // ラベルでアバターをぼかす・隠す人のアバターは出さない (UserAvatar と同じ判定)
        hideAvatar: (p) => {
          const ui = uiOf(profileModeration(p as AnyProfileView), 'avatar')
          return ui.blur || ui.filter
        },
      })
    : null,
)

// 引用投稿にも公式のモデレーション判定を適用する (本文: contentList、画像など: contentMedia)
const quoteDecision = computed(() => {
  if (record.value?.kind !== 'post') return null
  const v = record.value.view
  const asPost: PostView = {
    $type: 'app.bsky.feed.defs#postView',
    uri: v.uri,
    cid: v.cid,
    author: v.author,
    record: v.value,
    labels: v.labels,
    indexedAt: v.indexedAt,
  }
  return postModeration(asPost)
})
const router = useRouter()

function openQuote(event: MouseEvent, uri: string) {
  if (window.getSelection()?.toString()) return
  if ((event.target as Element | null)?.closest('a, button')) return
  router.push(threadRoute(uri))
}

const quoteUi = computed(() => uiOf(quoteDecision.value, 'contentList'))
const quoteMediaUi = computed(() => uiOf(quoteDecision.value, 'contentMedia'))
const quoteRecord = computed(() => (record.value?.kind === 'post' ? recordOf(record.value.view) : null))
</script>

<style scoped>
.post-embed {
  margin-top: 4px;
}

.external-card {
  display: flex;
  flex-direction: column;
  margin-top: 8px;
  border: 1px solid rgb(var(--v-theme-outline-variant, 200, 200, 200));
  border-radius: 8px;
  overflow: hidden;
  color: inherit;
  text-decoration: none;
}

.external-card:hover .external-card__title {
  text-decoration: underline;
}

.external-card__thumb {
  width: 100%;
  aspect-ratio: 1.91 / 1;
  object-fit: cover;
}

.external-card__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
}

.external-card__title {
  font-weight: 700;
}

.external-card__desc {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 0.875rem;
}

.external-card__details {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 8px;
  min-width: 0;
  font-size: 0.75rem;
  opacity: 0.8;
}

.external-card__source {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
  font-weight: 700;
}

.external-card__icon {
  width: 14px;
  height: 14px;
  border-radius: 3px;
  object-fit: cover;
  flex-shrink: 0;
}

.external-card__avatars {
  display: inline-flex;
}

.external-card__avatars img {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  object-fit: cover;
}

.external-card__avatars img + img {
  margin-left: -4px;
}

.external-card__authors {
  min-width: 0;
  overflow-wrap: anywhere;
}

.external-card__host {
  font-size: 0.75rem;
  opacity: 0.75;
}

.quote-card {
  margin-top: 8px;
  padding: 8px 12px;
  border: 1px solid rgb(var(--v-theme-outline-variant, 200, 200, 200));
  border-radius: 8px;
}

.quote-card--row {
  display: flex;
  gap: 12px;
  align-items: center;
}

/* 長いハンドルやフィード名で横にはみ出さないよう、折り返しを許可する */
.quote-card--row > div {
  min-width: 0;
  overflow-wrap: anywhere;
}

.quote-card--muted {
  display: flex;
  gap: 8px;
  align-items: center;
  opacity: 0.8;
}

.quote-card__link {
  display: block;
  cursor: pointer;
}

.quote-card__author {
  color: inherit !important;
  text-decoration: none !important;
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  margin-bottom: 4px;
}
</style>
