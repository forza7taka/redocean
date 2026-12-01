<template>
  <v-dialog :model-value="modelValue" max-width="420" @update:model-value="$emit('update:modelValue', $event)">
    <v-card :title="title">
      <v-card-text>
        <p class="mb-0">{{ text }}</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="error" variant="flat" @click="confirm">{{ confirmLabel }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
/** スペースの画面の確認 (削除・抜ける)。確かめたら閉じてから confirm を出す */
defineProps<{ modelValue: boolean; title: string; text: string; confirmLabel: string }>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; confirm: [] }>()

function confirm() {
  emit('update:modelValue', false)
  emit('confirm')
}
</script>
