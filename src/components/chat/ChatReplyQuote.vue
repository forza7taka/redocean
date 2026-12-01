<template>
  <!-- 返信先の引用 (#178)。読み込めたメッセージへの返信は、押すとそのメッセージへ移動する -->
  <button
    v-if="preview.kind === 'message'"
    type="button"
    class="chat-reply"
    :class="{ 'chat-reply--mine': mine }"
    @click="emit('jump', preview.id)"
  >
    <span class="sr-only">{{ $t('chat.replyTo') }}</span>
    <span class="chat-reply__name">{{ name }}</span>
    <span class="chat-reply__text">{{ preview.text || $t('chat.replyEmbedOnly') }}</span>
  </button>
  <div v-else class="chat-reply chat-reply--static" :class="{ 'chat-reply--mine': mine }">
    <span class="sr-only">{{ $t('chat.replyTo') }}</span>
    <span class="chat-reply__text">
      {{ preview.kind === 'deleted' ? $t('chat.replyToDeleted') : $t('chat.replyToBeforeJoin') }}
    </span>
  </div>
</template>

<script setup lang="ts">
import type { ReplyPreview } from '@/lib/chat'

defineProps<{ preview: ReplyPreview; name?: string | null; mine?: boolean }>()
const emit = defineEmits<{ jump: [id: string] }>()
</script>

<style scoped>
.chat-reply {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
  min-width: 0;
  margin: 0 0 6px;
  padding: 2px 0 2px 8px;
  border: 0;
  border-left: 3px solid var(--dads-text-sub);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: var(--font-size-14);
  text-align: start;
  cursor: pointer;
}

.chat-reply--static {
  cursor: default;
  font-style: italic;
}

.chat-reply--mine {
  border-left-color: currentcolor;
}

.chat-reply__name {
  font-weight: 700;
}

.chat-reply__text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow-wrap: anywhere;
}
</style>
