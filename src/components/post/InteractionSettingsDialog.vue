<template>
  <v-btn variant="text" size="small" :prepend-icon="icon" class="interaction-btn" @click="open = true">
    {{ summary }}
  </v-btn>
  <v-dialog v-model="open" max-width="440">
    <v-card :title="$t('interaction.title')">
      <v-card-text>
        <v-radio-group v-model="draft.reply" :label="$t('interaction.whoCanReply')" :disabled="!canRestrictReplies" hide-details>
          <v-radio :label="$t('interaction.everyone')" value="everyone" />
          <v-radio :label="$t('interaction.nobody')" value="nobody" />
          <v-radio :label="$t('interaction.custom')" value="custom" />
        </v-radio-group>
        <div v-if="draft.reply === 'custom' && canRestrictReplies" class="ml-8">
          <v-checkbox
            v-for="rule in RULES"
            :key="rule"
            v-model="draft.rules"
            :value="rule"
            :label="$t(`interaction.rules.${rule}`)"
            density="compact"
            hide-details
          />
        </div>
        <p v-if="!canRestrictReplies" class="text-body-small text-medium-emphasis mt-1">{{ $t('interaction.replyOnlyRoot') }}</p>
        <v-switch v-model="draft.disableQuotes" :label="$t('interaction.disableQuotes')" class="mt-4" hide-details />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="open = false">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="draft.reply === 'custom' && !draft.rules.length" @click="apply">{{
          $t('common.ok')
        }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { InteractionSettings, ReplyRule } from '@/lib/postGates'

const RULES: ReplyRule[] = ['mention', 'following', 'follower']

const model = defineModel<InteractionSettings>({ required: true })
const props = withDefaults(defineProps<{ canRestrictReplies?: boolean }>(), { canRestrictReplies: true })
const { t } = useI18n()
const open = ref(false)
const draft = reactive<InteractionSettings>({ ...model.value, rules: [...model.value.rules] })

// ダイアログを開くたびに現在の設定を編集用にコピーする
watch(open, (v) => {
  if (v) Object.assign(draft, { ...model.value, rules: [...model.value.rules] })
})

function apply() {
  model.value = { ...draft, rules: [...draft.rules] }
  open.value = false
}

const restricted = computed(() => props.canRestrictReplies && model.value.reply !== 'everyone')
const icon = computed(() => (restricted.value || model.value.disableQuotes ? 'mdi-shield-lock-outline' : 'mdi-earth'))
const summary = computed(() => {
  const parts: string[] = []
  if (!props.canRestrictReplies || model.value.reply === 'everyone') parts.push(t('interaction.summaryEveryone'))
  else if (model.value.reply === 'nobody') parts.push(t('interaction.summaryNobody'))
  else parts.push(t('interaction.summaryCustom'))
  if (model.value.disableQuotes) parts.push(t('interaction.summaryNoQuotes'))
  return parts.join(' · ')
})
</script>

<style scoped>
.interaction-btn {
  /* 長い文言 (フランス語など) でも切れないよう折り返す */
  height: auto !important;
  min-height: 32px;
  white-space: normal;
  text-align: start;
  max-width: 100%;
}

.interaction-btn :deep(.v-btn__content) {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}

</style>
