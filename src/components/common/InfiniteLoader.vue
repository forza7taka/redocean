<template>
  <div ref="sentinel" class="infinite-loader">
    <!-- 状態の変化だけを読み上げる (操作ボタンは live region の外に置く) -->
    <span class="sr-only" role="status" aria-live="polite">{{ statusText }}</span>
    <v-progress-circular v-if="loading" indeterminate size="28" aria-hidden="true" />
    <div v-else-if="error" class="infinite-loader__error">
      <p class="mb-2" aria-hidden="true">{{ $t('common.loadFailed') }}</p>
      <v-btn variant="outlined" color="primary" prepend-icon="mdi-reload" @click="$emit('load')">{{ $t('common.retry') }}</v-btn>
    </div>
    <span v-else-if="done && empty" class="text-medium-emphasis" aria-hidden="true">{{ emptyText || $t('common.empty') }}</span>
    <span v-else-if="done && showEnd" class="text-medium-emphasis" aria-hidden="true">{{ $t('common.end') }}</span>
    <v-btn v-else-if="!done" variant="text" @click="$emit('load')">{{ $t('common.loadMore') }}</v-btn>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementVisibility } from '@vueuse/core'
import { useSettingsStore } from '@/stores/settings'

const props = withDefaults(
  defineProps<{
    loading?: boolean
    done?: boolean
    /** 直近の読み込みエラー (あれば再試行ボタンを表示し、自動読み込みは止める) */
    error?: string | null
    empty?: boolean
    emptyText?: string
    showEnd?: boolean
    /** false なら自動で読み込まず、「さらに読み込む」ボタンだけにする (省略時は無限スクロールの設定に従う) */
    auto?: boolean
  }>(),
  // Boolean の省略は false になるため、undefined を既定にして設定に従わせる
  { auto: undefined, error: null, emptyText: '' },
)
const emit = defineEmits<{ load: [] }>()
const { t } = useI18n()
const sentinel = ref<HTMLElement | null>(null)
const settings = useSettingsStore()
// 無限スクロールをオフにしたとき (TODO #65) は、ボタンを押したときだけ読み込む
const autoLoad = computed(() => props.auto ?? settings.features.infiniteScroll)

// 画面下部 600px 手前で見えている間は、読み込み完了のたびに続きを取りに行く
// (1 ページが短くて番兵が見えたままでも、IntersectionObserver が再発火しないため)
const visible = useElementVisibility(sentinel, { rootMargin: '600px 0px' })
watch(
  [visible, () => props.loading, () => props.done, () => props.error, autoLoad],
  ([isVisible, loading, done, error, auto]) => {
    if (auto && isVisible && !loading && !done && !error) emit('load')
  },
  { flush: 'post' },
)

const statusText = computed(() => {
  if (props.loading) return t('common.loading')
  if (props.error) return t('common.loadFailed')
  if (props.done && props.empty) return props.emptyText || t('common.empty')
  return ''
})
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
