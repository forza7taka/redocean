<template>
  <v-dialog :model-value="modelValue" max-width="420" @update:model-value="$emit('update:modelValue', $event)">
    <v-card :title="$t('moderationPlus.muteTitle', { handle })">
      <v-card-text>
        <v-radio-group v-model="duration" :label="$t('moderationPlus.muteDuration')" hide-details>
          <v-radio v-for="d in MUTE_DURATIONS" :key="d" :value="d" :label="$t(`moderationPlus.durations.${d}`)" />
        </v-radio-group>
        <p class="text-body-small text-medium-emphasis mt-3 mb-0">{{ $t('moderationPlus.timedMuteNote') }}</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" @click="select">{{ $t('moderationPlus.mute') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { MUTE_DURATIONS } from '@/lib/mutes'
import type { MuteDuration } from '@/lib/mutes'

const props = defineProps<{ modelValue: boolean; handle: string }>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; select: [MuteDuration] }>()
const duration = ref<MuteDuration>('forever')

watch(
  () => props.modelValue,
  (open) => {
    if (open) duration.value = 'forever'
  },
)

function select() {
  emit('update:modelValue', false)
  emit('select', duration.value)
}
</script>
