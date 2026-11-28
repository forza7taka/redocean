<template>
  <div class="image-grid" :class="`image-grid--${Math.min(images.length, 4)}`">
    <button
      v-for="(img, i) in images"
      :key="i"
      type="button"
      class="image-grid__item"
      :aria-label="img.alt || $t('post.image', { n: i + 1 })"
      @click.stop="open(i)"
    >
      <img
        :src="img.thumb"
        :alt="img.alt"
        loading="lazy"
        :style="images.length === 1 && img.aspectRatio ? { aspectRatio: `${img.aspectRatio.width} / ${img.aspectRatio.height}` } : null"
      />
      <span v-if="img.alt" class="image-grid__alt">ALT</span>
    </button>
    <v-dialog v-model="viewer" fullscreen>
      <v-card color="black" class="image-viewer" @click="viewer = false">
        <v-btn
          icon="mdi-close"
          class="image-viewer__close"
          variant="text"
          color="white"
          :aria-label="$t('common.close')"
          @click="viewer = false"
        />
        <v-carousel v-model="index" height="100%" hide-delimiters :show-arrows="images.length > 1 ? 'hover' : false" @click.stop>
          <v-carousel-item v-for="(img, i) in images" :key="i">
            <figure class="image-viewer__figure">
              <img :src="img.fullsize" :alt="img.alt" />
              <figcaption v-if="img.alt">{{ img.alt }}</figcaption>
            </figure>
          </v-carousel-item>
        </v-carousel>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { DisplayImage } from '@/types'

defineProps<{ images: DisplayImage[] }>()
const viewer = ref(false)
const index = ref(0)

function open(i: number) {
  index.value = i
  viewer.value = true
}
</script>

<style scoped>
.image-grid {
  display: grid;
  gap: 4px;
  border-radius: 8px;
  overflow: hidden;
  margin-top: 8px;
}

.image-grid--2,
.image-grid--4 {
  grid-template-columns: 1fr 1fr;
}

.image-grid--3 {
  grid-template-columns: 1fr 1fr;
}

.image-grid--3 .image-grid__item:first-child {
  grid-row: span 2;
}

.image-grid__item {
  position: relative;
  padding: 0;
  border: 0;
  background: rgb(var(--v-theme-surface-variant));
  cursor: zoom-in;
  display: block;
  min-height: 0;
}

.image-grid__item img {
  display: block;
  width: 100%;
  height: 100%;
  max-height: 520px;
  object-fit: cover;
}

.image-grid--2 .image-grid__item img,
.image-grid--3 .image-grid__item img,
.image-grid--4 .image-grid__item img {
  aspect-ratio: 1 / 1;
}

.image-grid__alt {
  position: absolute;
  left: 6px;
  bottom: 6px;
  background: rgb(0 0 0 / 70%);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 4px;
}

.image-viewer__close {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
}

.image-viewer__figure {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 0;
}

.image-viewer__figure img {
  max-width: 100%;
  max-height: calc(100% - 64px);
  object-fit: contain;
}

.image-viewer__figure figcaption {
  color: #fff;
  padding: 8px 16px;
  max-width: 720px;
  white-space: pre-wrap;
}
</style>
