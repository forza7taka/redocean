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
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'

const props = defineProps({
  /** app.bsky.embed.video#view */
  video: { type: Object, required: true },
})
const el = ref(null)
let hls = null
let attached = false

const aspect = computed(() =>
  props.video.aspectRatio ? { aspectRatio: `${props.video.aspectRatio.width} / ${props.video.aspectRatio.height}` } : { aspectRatio: '16 / 9' },
)

// HLS (m3u8) は Safari ではネイティブ再生、それ以外は hls.js を遅延読み込みする
async function attach() {
  if (attached) return
  attached = true
  const video = el.value
  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = props.video.playlist
    video.play()
    return
  }
  const { default: Hls } = await import('hls.js')
  if (Hls.isSupported()) {
    hls = new Hls()
    hls.loadSource(props.video.playlist)
    hls.attachMedia(video)
    hls.on(Hls.Events.MANIFEST_PARSED, () => video.play())
  }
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
</style>
