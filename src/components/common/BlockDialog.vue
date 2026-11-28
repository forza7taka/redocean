<template>
  <!-- ブロックの確認。期限付きブロック (#107) がオンなら期間も選ぶ -->
  <v-dialog :model-value="modelValue" max-width="420" @update:model-value="$emit('update:modelValue', $event)">
    <v-card :title="$t('smallProfile.block.title', { handle })">
      <v-card-text>
        <p class="mb-0">{{ $t('profile.blockConfirm') }}</p>
        <template v-if="settings.features.timedBlock">
          <v-radio-group v-model="duration" :label="$t('smallProfile.block.duration')" hide-details class="mt-3">
            <v-radio v-for="d in MUTE_DURATIONS" :key="d" :value="d" :label="$t(`moderationPlus.durations.${d}`)" />
          </v-radio-group>
          <p class="text-body-small text-medium-emphasis mt-3 mb-0">{{ $t('smallProfile.block.note') }}</p>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="error" variant="flat" @click="select">{{ $t('smallProfile.block.confirm') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { MUTE_DURATIONS } from '@/lib/mutes'
import type { MuteDuration } from '@/lib/mutes'
import { useSettingsStore } from '@/stores/settings'

const props = defineProps<{ modelValue: boolean; handle: string }>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; select: [MuteDuration] }>()
const settings = useSettingsStore()
const duration = ref<MuteDuration>('forever')

watch(
  () => props.modelValue,
  (open) => {
    if (open) duration.value = 'forever'
  },
)

function select() {
  emit('update:modelValue', false)
  emit('select', settings.features.timedBlock ? duration.value : 'forever')
}
</script>
