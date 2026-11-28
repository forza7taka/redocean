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
          <span class="external-card__host"><v-icon icon="mdi-open-in-new" size="14" /> {{ externalHost }}</span>
        </span>
      </a>
    </ContentWarning>

    <!-- 引用 (record) -->
    <template v-if="record">
      <div v-if="record.kind === 'post'" class="quote-card">
        <ContentWarning :ui="quoteUi" :allow-filter="true">
          <router-link :to="threadRoute(record.view.uri)" class="quote-card__link">
            <span class="quote-card__author">
              <UserAvatar :profile="record.view.author" :size="20" :link="false" />
              <strong class="text-truncate">{{ record.view.author.displayName || record.view.author.handle }}</strong>
              <span class="text-medium-emphasis text-truncate">@{{ record.view.author.handle }}</span>
            </span>
            <RichTextView v-if="record.view.value?.text" :text="record.view.value.text" :facets="record.view.value.facets" />
          </router-link>
          <PostEmbed v-if="depth < 1 && record.view.embeds?.length" :embed="record.view.embeds[0]" :depth="depth + 1" />
        </ContentWarning>
      </div>
      <div v-else-if="record.kind === 'feed'" class="quote-card quote-card--row">
        <v-avatar rounded="lg" size="40" color="surface-variant">
          <v-img v-if="record.view.avatar" :src="record.view.avatar" alt="" cover />
          <v-icon v-else icon="mdi-rss" />
        </v-avatar>
        <div>
          <router-link :to="{ name: 'feed', params: { uri: record.view.uri } }" class="font-weight-bold">{{ record.view.displayName }}</router-link>
          <div class="text-medium-emphasis text-body-small">{{ $t('feeds.by', { handle: record.view.creator?.handle }) }}</div>
        </div>
      </div>
      <div v-else-if="record.kind === 'list'" class="quote-card quote-card--row">
        <v-icon icon="mdi-format-list-bulleted" />
        <div>
          <strong>{{ record.view.name }}</strong>
          <div class="text-medium-emphasis text-body-small">{{ $t('post.listBy', { handle: record.view.creator?.handle }) }}</div>
        </div>
      </div>
      <div v-else-if="record.kind === 'other'" class="quote-card quote-card--muted">
        <v-icon icon="mdi-link-variant" size="18" /> {{ $t('post.unsupportedEmbed') }}
      </div>
      <div v-else class="quote-card quote-card--muted">
        <v-icon icon="mdi-eye-off-outline" size="18" />
        {{ record.kind === 'blocked' ? $t('post.quoteBlocked') : record.kind === 'detached' ? $t('post.quoteDetached') : $t('post.quoteNotFound') }}
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import ImageGrid from './ImageGrid.vue'
import VideoPlayer from './VideoPlayer.vue'
import RichTextView from './RichTextView.vue'
import ContentWarning from './ContentWarning.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { postModeration, uiOf } from '@/lib/moderation'
import { safeHttpUrl, threadRoute } from '@/lib/uri'

const props = defineProps({
  embed: { type: Object, default: null },
  /** 親投稿のメディア用モデレーション UI (contentMedia) */
  mediaUi: { type: Object, default: null },
  depth: { type: Number, default: 0 },
})

function toMedia(view) {
  if (!view) return null
  switch (view.$type) {
    case 'app.bsky.embed.images#view':
      return { kind: 'images', images: view.images }
    case 'app.bsky.embed.gallery#view':
      return {
        kind: 'images',
        images: (view.items ?? [])
          .filter((i) => i.fullsize)
          .map((i) => ({ thumb: i.thumbnail, fullsize: i.fullsize, alt: i.alt, aspectRatio: i.aspectRatio })),
      }
    case 'app.bsky.embed.video#view':
      return { kind: 'video', video: view }
    case 'app.bsky.embed.external#view':
      return { kind: 'external', external: view.external }
    default:
      return null
  }
}

function toRecord(view) {
  if (!view) return null
  const r = view.record
  switch (r?.$type) {
    case 'app.bsky.embed.record#viewRecord':
      return { kind: 'post', view: r }
    case 'app.bsky.embed.record#viewNotFound':
      return { kind: 'notFound' }
    case 'app.bsky.embed.record#viewBlocked':
      return { kind: 'blocked' }
    case 'app.bsky.embed.record#viewDetached':
      return { kind: 'detached' }
    case 'app.bsky.feed.defs#generatorView':
      return { kind: 'feed', view: r }
    case 'app.bsky.graph.defs#listView':
      return { kind: 'list', view: r }
    default:
      return { kind: 'other' }
  }
}

const media = computed(() => {
  const e = props.embed
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') return toMedia(e.media)
  return toMedia(e)
})

const record = computed(() => {
  const e = props.embed
  if (e?.$type === 'app.bsky.embed.record#view') return toRecord(e)
  if (e?.$type === 'app.bsky.embed.recordWithMedia#view') return toRecord(e.record)
  return null
})

const externalHref = computed(() => (media.value?.kind === 'external' ? safeHttpUrl(media.value.external.uri) : null))
const externalHost = computed(() => {
  try {
    return new URL(externalHref.value).hostname
  } catch {
    return ''
  }
})

// 引用投稿にも公式のモデレーション判定を適用する
const quoteUi = computed(() => {
  if (record.value?.kind !== 'post') return null
  const v = record.value.view
  const decision = postModeration({ ...v, $type: 'app.bsky.feed.defs#postView', record: v.value })
  return uiOf(decision, 'contentList')
})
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
.quote-card--muted {
  display: flex;
  gap: 8px;
  align-items: center;
  opacity: 0.8;
}
.quote-card__link {
  color: inherit;
  text-decoration: none;
  display: block;
}
.quote-card__author {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  margin-bottom: 4px;
}
</style>
