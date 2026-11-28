<template>
  <div ref="sentinel" class="infinite-loader" role="status" aria-live="polite">
    <v-progress-circular v-if="loading" indeterminate size="28" :aria-label="$t('common.loading')" />
    <span v-else-if="done && empty" class="text-medium-emphasis">{{ emptyText || $t('common.empty') }}</span>
    <span v-else-if="done && showEnd" class="text-medium-emphasis">{{ $t('common.end') }}</span>
    <v-btn v-else-if="!done" variant="text" @click="$emit('load')">{{ $t('common.loadMore') }}</v-btn>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

const props = defineProps({
  loading: Boolean,
  done: Boolean,
  empty: Boolean,
  emptyText: { type: String, default: '' },
  showEnd: Boolean,
})
const emit = defineEmits(['load'])
const sentinel = ref(null)

useIntersectionObserver(
  sentinel,
  ([entry]) => {
    if (entry?.isIntersecting && !props.loading && !props.done) emit('load')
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
</style>
