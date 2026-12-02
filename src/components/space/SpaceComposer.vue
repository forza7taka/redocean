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
      :error-messages="tooLong ? $t('spaces.common.textTooLong', { n: MAX_SPACE_TEXT_GRAPHEMES }) : undefined"
      hide-details="auto"
    />
    <div class="space-composer__footer">
      <span class="text-body-small" :class="tooLong ? 'text-error' : 'text-medium-emphasis'" aria-live="polite">
        {{ $t('spaces.common.count', { n: count, max: MAX_SPACE_TEXT_GRAPHEMES }) }}
      </span>
      <v-btn type="submit" color="primary" variant="flat" :loading="busy" :disabled="!canSubmit">{{ buttonLabel }}</v-btn>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { MAX_SPACE_TEXT_GRAPHEMES, graphemeCount, textProblem } from '@/lib/spaceContent'

/** スペースに書く本文の入力欄 (300 書記素まで)。送信中は押せない */
const props = defineProps<{ label: string; buttonLabel: string; busy: boolean }>()
const emit = defineEmits<{ submit: [string] }>()

const text = ref('')
const count = computed(() => graphemeCount(text.value))
const tooLong = computed(() => textProblem(text.value) === 'tooLong')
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
