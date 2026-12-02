<template>
  <!-- 投稿を開く操作 (PostItem のクリック) にしない -->
  <div class="pb-footer" @click.stop>
    <div v-if="folder || note" class="pb-footer__info">
      <span v-if="folder" class="pb-footer__folder text-body-small">
        <v-icon icon="mdi-folder-outline" size="small" aria-hidden="true" />
        <span class="sr-only">{{ $t('bookmarks.private.folder') }}:</span>
        <span class="pb-footer__folder-name">{{ folder.name }}</span>
      </span>
      <div v-if="note" class="pb-footer__note text-body-small">
        <v-icon icon="mdi-lock-outline" size="small" aria-hidden="true" class="pb-footer__note-icon" />
        <span class="sr-only">{{ $t('bookmarks.private.noteLabel') }}:</span>
        <!-- メモはテキストとして表示する (HTML として解釈しない) -->
        <span class="pb-footer__note-text">{{ note }}</span>
      </div>
    </div>
    <v-btn
      variant="text"
      size="small"
      prepend-icon="mdi-folder-edit-outline"
      :aria-label="$t('bookmarks.private.editFor', { name: authorName })"
      class="pb-footer__edit"
      @click="$emit('edit')"
    >
      {{ $t('bookmarks.private.edit') }}
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import type { BookmarkFolder } from '@/lib/privateBookmarks'

/** ブックマークの投稿の下に出す、フォルダ・メモ (自分だけに見える) と編集の入口 (#219) */
defineProps<{
  folder: BookmarkFolder | null
  note?: string
  /** 編集ボタンの名前に使う (どの投稿のものか分かるように) */
  authorName: string
}>()
defineEmits<{ edit: [] }>()
</script>

<style scoped>
.pb-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  align-items: flex-start;
  justify-content: space-between;
  margin: 0 0 8px;
  cursor: auto;
}

.pb-footer__info {
  display: flex;
  flex: 1 1 200px;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.pb-footer__folder {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  max-width: 100%;
  padding: 0 8px;
  border: 1px solid var(--dads-border);
  border-radius: 999px;
  align-self: flex-start;
}

.pb-footer__folder-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pb-footer__note {
  display: flex;
  gap: 4px;
  padding: 4px 8px;
  border-left: 3px solid rgb(var(--v-theme-primary));
  background: rgb(var(--v-theme-on-surface), 0.04);
}

.pb-footer__note-icon {
  margin-top: 3px;
}

.pb-footer__note-text {
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.pb-footer__edit {
  margin-left: auto;
}
</style>
