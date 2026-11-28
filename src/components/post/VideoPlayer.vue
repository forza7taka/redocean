<template>
  <div class="video-player" :style="aspect">
    <video
      ref="el"
      controls
      playsinline
      preload="none"
      :poster="video.thumbnail"
      :aria-label="video.alt || $t('post.video')"
      @play="attach"
      @volumechange="saveVolume"
    />
  </div>
  <!-- 動画の ALT (代替テキスト) は画面にも出せるようにする -->
  <div v-if="video.alt && settings.features.videoAlt" class="video-alt">
    <v-btn size="x-small" variant="tonal" :aria-expanded="showAlt" @click.stop="showAlt = !showAlt">ALT</v-btn>
    <p v-if="showAlt" class="video-alt__text">{{ video.alt }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { AppBskyEmbedVideo } from '@atproto/api'
import type Hls from 'hls.js'
import { useSettingsStore } from '@/stores/settings'

const props = defineProps<{ video: AppBskyEmbedVideo.View }>()
const settings = useSettingsStore()
const el = ref<HTMLVideoElement | null>(null)
const showAlt = ref(false)
let hls: Hls | null = null
let attached = false

const aspect = computed(() =>
  props.video.aspectRatio
    ? { aspectRatio: `${props.video.aspectRatio.width} / ${props.video.aspectRatio.height}` }
    : { aspectRatio: '16 / 9' },
)

// HLS (m3u8) は Safari ではネイティブ再生、それ以外は hls.js を遅延読み込みする
async function attach() {
  if (attached) return
  attached = true
  const video = el.value
  if (!video) return
  // 前回の音量・ミュートを引き継ぐ
  if (settings.features.rememberVideoVolume) {
    video.volume = settings.video.volume
    video.muted = settings.video.muted
  }
  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = props.video.playlist
    video.play()
    return
  }
  const { default: HlsClass } = await import('hls.js')
  if (HlsClass.isSupported()) {
    hls = new HlsClass()
    hls.loadSource(props.video.playlist)
    hls.attachMedia(video)
    hls.on(HlsClass.Events.MANIFEST_PARSED, () => video.play())
  }
}

function saveVolume() {
  const video = el.value
  if (!video || !attached || !settings.features.rememberVideoVolume) return
  settings.video = { volume: video.volume, muted: video.muted }
}

onBeforeUnmount(() => hls?.destroy())
</script>

<style scoped>
.video-player {
  margin-top: 8px;
  max-height: 520px;
  border-radius: 8px;
  overflow: hidden;
  background: #000;
}

.video-player video {
  width: 100%;
  height: 100%;
  display: block;
}

.video-alt {
  margin-top: 4px;
}

.video-alt__text {
  margin: 4px 0 0;
  padding: 8px;
  border-radius: 4px;
  background: var(--dads-bg-sub, rgb(0 0 0 / 4%));
  font-size: var(--font-size-14);
  white-space: pre-wrap;
}
</style>
