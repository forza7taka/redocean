<template>
  <!-- アカウントの自己ラベル (#105): プロフィールのレコードの labels で、成人向けのアカウントと申告する -->
  <section class="self-labels" :aria-labelledby="`${uid}-title`">
    <h2 :id="`${uid}-title`" class="self-labels__title">{{ $t('smallProfile.selfLabel.title') }}</h2>
    <p class="text-body-small text-medium-emphasis mb-2">{{ $t('smallProfile.selfLabel.help') }}</p>
    <v-alert v-if="error" type="warning" variant="tonal" density="compact">{{ $t('smallProfile.selfLabel.loadFailed') }}</v-alert>
    <div v-else-if="!loaded" class="text-body-small text-medium-emphasis py-2">{{ $t('common.loading') }}</div>
    <template v-else>
      <v-radio-group
        :model-value="modelValue.adult ?? 'none'"
        :label="$t('smallProfile.selfLabel.adult')"
        hide-details
        @update:model-value="setAdult"
      >
        <v-radio value="none" :label="$t('smallProfile.selfLabel.none')" />
        <v-radio v-for="v in ADULT_SELF_LABELS" :key="v" :value="v">
          <template #label>
            <span>
              <span class="d-block">{{ $t(`moderation.labelNames.${v}`) }}</span>
              <span class="d-block text-body-small text-medium-emphasis">{{ $t(`moderation.labelDescriptions.${v}`) }}</span>
            </span>
          </template>
        </v-radio>
      </v-radio-group>
      <v-checkbox :model-value="modelValue.graphic" hide-details class="mt-2" @update:model-value="setGraphic">
        <template #label>
          <span>
            <span class="d-block">{{ $t('moderation.labelNames.graphic-media') }}</span>
            <span class="d-block text-body-small text-medium-emphasis">{{ $t('moderation.labelDescriptions.graphic-media') }}</span>
          </span>
        </template>
      </v-checkbox>
      <p class="text-body-small text-medium-emphasis mt-2 mb-0">{{ $t('smallProfile.selfLabel.note') }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { ADULT_SELF_LABELS } from '@/lib/selfLabels'
import type { AccountSelfLabels, AdultSelfLabel } from '@/lib/selfLabels'

const props = defineProps<{ modelValue: AccountSelfLabels; loaded: boolean; error: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [AccountSelfLabels] }>()
const uid = useId()

function setAdult(v: unknown) {
  const adult = (ADULT_SELF_LABELS as readonly string[]).includes(v as string) ? (v as AdultSelfLabel) : null
  emit('update:modelValue', { ...props.modelValue, adult })
}

function setGraphic(v: boolean | null) {
  emit('update:modelValue', { ...props.modelValue, graphic: Boolean(v) })
}
</script>

<style scoped>
.self-labels {
  margin-top: 24px;
}

.self-labels__title {
  font-size: var(--font-size-18, 1.125rem);
  font-weight: 700;
  margin: 0 0 4px;
}
</style>
