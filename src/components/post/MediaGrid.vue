<template>
  <div>
    <ul class="media-grid">
      <li v-for="cell in cells" :key="cell.uri" class="media-grid__cell">
        <router-link :to="threadRoute(cell.uri)" class="media-grid__link" :aria-label="cell.label">
          <img v-if="cell.thumb && !cell.hidden" :src="cell.thumb" alt="" loading="lazy" class="media-grid__img" />
          <span v-else class="media-grid__placeholder" aria-hidden="true">
            <v-icon :icon="cell.hidden ? 'mdi-eye-off-outline' : 'mdi-play-circle-outline'" size="32" />
          </span>
          <span v-if="cell.video || cell.count > 1" class="media-grid__badge" aria-hidden="true">
            <v-icon :icon="cell.video ? 'mdi-play' : 'mdi-image-multiple'" size="16" />
          </span>
        </router-link>
      </li>
    </ul>
    <p v-if="guard.paused.value && !done" class="media-grid__paused text-body-small text-medium-emphasis">
      {{ $t('displayPlus.media.paused') }}
    </p>
    <InfiniteLoader
      :loading="loading"
      :done="done"
      :error="error"
      :empty="cells.length === 0"
      :auto="guard.paused.value ? false : undefined"
      @load="onLoad"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { mediaThumb } from '@/lib/mediaGrid'
import { useAutoLoadGuard } from '@/lib/autoLoadGuard'
import { postModeration, uiOf } from '@/lib/moderation'
import { hasImageWithoutAlt } from '@/lib/post'
import { threadRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import type { FeedViewPost } from '@/types'

const props = withDefaults(defineProps<{ items: FeedViewPost[]; loading?: boolean; done?: boolean; error?: string | null }>(), {
  error: null,
})
const emit = defineEmits(['load'])

const { t } = useI18n()
const settings = useSettingsStore()
const accounts = useAccountsStore()

// 一覧表示 (FeedList) と同じく、モデレーションと「ALT のない画像を隠す」に従う
const cells = computed(() => {
  const seen = new Set<string>()
  const out: { uri: string; thumb: string; hidden: boolean; video: boolean; count: number; label: string }[] = []
  for (const item of props.items) {
    const post = item.post
    if (seen.has(post.uri)) continue
    seen.add(post.uri)
    const media = mediaThumb(post)
    if (!media) continue
    const decision = postModeration(post)
    if (uiOf(decision, 'contentList').filter) continue
    if (settings.display.hideNoAltImages && post.author.did !== accounts.activeDid && hasImageWithoutAlt(post)) continue
    const hidden = uiOf(decision, 'contentMedia').blur || uiOf(decision, 'contentList').blur
    const kind = media.video ? t('displayPlus.media.video') : media.count > 1 ? t('displayPlus.media.count', { n: media.count }) : ''
    const base = media.alt && !hidden ? t('displayPlus.media.openPostAlt', { alt: media.alt }) : t('displayPlus.media.openPost')
    const label = [base, kind, hidden ? t('displayPlus.media.hidden') : ''].filter(Boolean).join('、')
    out.push({ uri: post.uri, thumb: media.thumb, hidden, video: media.video, count: media.count, label })
  }
  return out
})

// 画像・動画のない投稿が続く元 (Following など) で、自動の読み込みが止まらなくならないようにする
const guard = useAutoLoadGuard({
  active: () => true,
  auto: () => settings.features.infiniteScroll,
  loading: () => props.loading,
  shown: () => cells.value.length,
  loaded: () => props.items.length,
})

function onLoad() {
  guard.resume()
  emit('load')
}
</script>

<style scoped>
.media-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2px;
  list-style: none;
  padding: 0;
  margin: 0;
}

.media-grid__paused {
  margin: 16px 16px 0;
  text-align: center;
}

.media-grid__cell {
  aspect-ratio: 1;
  min-width: 0;
}

.media-grid__link {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: rgb(var(--v-theme-surface-variant));
  color: inherit;
}

.media-grid__link:focus-visible {
  outline: 3px solid #00118f;
  outline-offset: -3px;
}

.media-grid__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.media-grid__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.media-grid__badge {
  position: absolute;
  top: 4px;
  right: 4px;
  display: flex;
  padding: 2px;
  border-radius: 4px;
  background: rgb(0 0 0 / 60%);
  color: #fff;
}
</style>
