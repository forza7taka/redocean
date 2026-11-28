<template>
  <div v-if="hidden" class="content-warning">
    <button
      type="button"
      class="content-warning__toggle"
      :disabled="ui?.noOverride"
      :aria-expanded="revealed"
      @click.stop="revealed = !revealed"
    >
      <v-icon icon="mdi-alert-circle-outline" size="18" />
      <span class="content-warning__label">{{ label }}</span>
      <span v-if="!ui?.noOverride" class="content-warning__action">{{ revealed ? $t('moderation.hide') : $t('moderation.show') }}</span>
    </button>
    <div v-if="revealed && !ui?.noOverride" class="content-warning__content">
      <slot />
    </div>
  </div>
  <slot v-else />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { describeCause } from '@/lib/moderation'
import type { ModerationUILike } from '@/lib/moderation'

const props = defineProps<{
  /** ModerationUI (decision.ui(context)) */
  ui?: ModerationUILike | null
  /** filter 判定もワーニング表示として扱う (スレッド表示や引用で使用) */
  allowFilter?: boolean
}>()
const { t, locale } = useI18n()
const revealed = ref(false)

const causes = computed(() => {
  if (!props.ui) return []
  if (props.ui.blur) return props.ui.blurs
  if (props.allowFilter && props.ui.filter) return props.ui.filters
  return []
})
const hidden = computed(() => causes.value.length > 0)
const label = computed(() => {
  const names = [...new Set(causes.value.map((c) => describeCause(c, t, locale.value)))]
  return names.join(' / ')
})
</script>

<style scoped>
.content-warning__toggle {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  margin-top: 8px;
  border-radius: 8px;
  border: 1px solid currentcolor;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.content-warning__toggle:disabled {
  cursor: default;
}

.content-warning__label {
  flex: 1;
  font-weight: 700;
}

.content-warning__action {
  text-decoration: underline;
}
</style>
