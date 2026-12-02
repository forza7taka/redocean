<template>
  <form class="space-composer" @submit.prevent="submit">
    <v-textarea
      v-model="text"
      :label="label"
      variant="outlined"
      density="comfortable"
      rows="3"
      auto-grow
      :disabled="busy"
      :error-messages="errorMessage"
      hide-details="auto"
    />
    <div class="space-composer__footer">
      <span class="text-body-small" :class="tooLong ? 'text-error' : 'text-medium-emphasis'" aria-live="polite">
        {{ countText }}
      </span>
      <v-btn type="submit" color="primary" variant="flat" :loading="busy" :disabled="!canSubmit">{{ buttonLabel }}</v-btn>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { MAX_SPACE_TEXT_BYTES, MAX_SPACE_TEXT_GRAPHEMES, textLength, textProblem } from '@/lib/spaceContent'

/**
 * スペースに書く本文の入力欄 (300 書記素・3000 バイトまで)。送信中は押せない。
 * バイトの上限で長すぎるとき (絵文字を多く入れたとき) は、文字数ではなくバイト数とその理由を出す
 */
const props = defineProps<{ label: string; buttonLabel: string; busy: boolean }>()
const emit = defineEmits<{ submit: [string] }>()

const text = ref('')
const { t } = useI18n()
const length = computed(() => textLength(text.value))
const tooLong = computed(() => length.value.over !== null)
const errorMessage = computed(() => {
  if (length.value.over === 'graphemes') return t('spaces.common.textTooLong', { n: MAX_SPACE_TEXT_GRAPHEMES })
  if (length.value.over === 'bytes') return t('spaces.common.textTooManyBytes', { n: MAX_SPACE_TEXT_BYTES })
  return undefined
})
const countText = computed(() =>
  length.value.over === 'bytes'
    ? t('spaces.common.byteCount', { n: length.value.bytes, max: MAX_SPACE_TEXT_BYTES })
    : t('spaces.common.count', { n: length.value.graphemes, max: MAX_SPACE_TEXT_GRAPHEMES }),
)
const canSubmit = computed(() => !props.busy && textProblem(text.value) === null)

function submit() {
  if (!canSubmit.value) return
  emit('submit', text.value)
}

/** 送れたら呼び出し側で空にする */
function clear() {
  text.value = ''
}

defineExpose({ clear })
</script>

<style scoped>
.space-composer__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}
</style>
