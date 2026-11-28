<template>
  <div ref="sentinel" class="infinite-loader" role="status" aria-live="polite">
    <v-progress-circular v-if="loading" indeterminate size="28" :aria-label="$t('common.loading')" />
    <div v-else-if="error" class="infinite-loader__error">
      <p class="mb-2">{{ $t('common.loadFailed') }}</p>
      <v-btn variant="outlined" color="primary" prepend-icon="mdi-reload" @click="$emit('load')">{{ $t('common.retry') }}</v-btn>
    </div>
    <span v-else-if="done && empty" class="text-medium-emphasis">{{ emptyText || $t('common.empty') }}</span>
    <span v-else-if="done && showEnd" class="text-medium-emphasis">{{ $t('common.end') }}</span>
    <v-btn v-else-if="!done" variant="text" @click="$emit('load')">{{ $t('common.loadMore') }}</v-btn>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

const props = defineProps<{
  loading?: boolean
  done?: boolean
  /** 直近の読み込みエラー (あれば再試行ボタンを表示し、自動読み込みは止める) */
  error?: string | null
  empty?: boolean
  emptyText?: string
  showEnd?: boolean
}>()
const emit = defineEmits<{ load: [] }>()
const sentinel = ref<HTMLElement | null>(null)

useIntersectionObserver(
  sentinel,
  ([entry]) => {
    if (entry?.isIntersecting && !props.loading && !props.done && !props.error) emit('load')
  },
  { rootMargin: '600px 0px' },
)
</script>

<style scoped>
.infinite-loader {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}
.infinite-loader__error {
  text-align: center;
}
</style>
