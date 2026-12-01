<template>
  <article class="space-item">
    <UserAvatar :profile="profile ?? null" :size="40" />
    <div class="space-item__body">
      <div class="space-item__head">
        <span class="space-item__name text-truncate font-weight-bold">{{ profile?.displayName || profile?.handle || author }}</span>
        <span v-if="profile?.handle" class="space-item__handle text-truncate text-medium-emphasis">@{{ profile.handle }}</span>
        <time class="space-item__time text-medium-emphasis" :datetime="createdAt" :title="formatFullDate(createdAt, locale)">
          {{ formatDate(createdAt, locale) }}
        </time>
      </div>
      <!-- 他の人が書いた本文なので、文字列として出す (HTML・リンクとしては解釈しない) -->
      <p class="space-item__text" :lang="lang">{{ text }}</p>
    </div>
    <v-btn
      v-if="deletable"
      icon="mdi-delete-outline"
      size="small"
      variant="text"
      :aria-label="deleteLabel"
      :loading="deleting"
      @click="$emit('delete')"
    />
  </article>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { formatDate, formatFullDate } from '@/lib/format'
import type { ProfileViewDetailed } from '@/types'

/** スペースの投稿・書き込み 1 件 (親しい友だちの投稿・掲示板) */
defineProps<{
  author: string
  profile?: ProfileViewDetailed
  text: string
  createdAt: string
  lang?: string
  deletable?: boolean
  deleting?: boolean
  deleteLabel?: string
}>()
defineEmits<{ delete: [] }>()
const { locale } = useI18n()
</script>

<style scoped>
.space-item {
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.space-item__body {
  flex: 1;
  min-width: 0;
}

.space-item__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 6px;
  min-width: 0;
}

.space-item__name,
.space-item__handle {
  max-width: 100%;
}

.space-item__time {
  font-size: var(--font-size-14);
}

.space-item__text {
  margin: 4px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
