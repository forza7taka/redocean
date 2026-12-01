<template>
  <div ref="body" class="deck-column__body">
    <!-- DM の権限がないアプリパスワードでログインしている場合 -->
    <div v-if="unavailable" class="deck-chat__unavailable">
      <p>{{ $t('chat.unavailable') }}</p>
    </div>
    <template v-else>
      <ul class="deck-chat">
        <li v-for="c in items" :key="c.id">
          <router-link :to="{ name: 'chatConvo', params: { convoId: c.id } }" class="deck-chat__convo">
            <span class="deck-chat__avatars" aria-hidden="true">
              <UserAvatar
                v-for="m in avatarMembers(c)"
                :key="m.did"
                :profile="m"
                :size="avatarMembers(c).length > 1 ? 26 : 36"
                :link="false"
              />
            </span>
            <span class="deck-chat__body">
              <span class="deck-chat__head">
                <span class="deck-chat__title">
                  <v-icon v-if="isGroup(c)" icon="mdi-account-group" size="16" class="mr-1" aria-hidden="true" />
                  {{ convoTitle(c, accounts.activeDid) }}
                </span>
                <time
                  v-if="lastMessageAt(c)"
                  :datetime="lastMessageAt(c)"
                  :title="formatFullDate(lastMessageAt(c), locale)"
                  class="deck-chat__time"
                  >{{ formatDate(lastMessageAt(c), locale) }}</time
                >
              </span>
              <span class="deck-chat__preview" :class="{ 'deck-chat__preview--unread': c.unreadCount > 0 }">{{ previewText(c) }}</span>
            </span>
            <v-badge
              v-if="c.unreadCount"
              :content="c.unreadCount"
              color="primary"
              inline
              :aria-label="$t('chat.unread', { n: c.unreadCount })"
            />
          </router-link>
        </li>
      </ul>
      <InfiniteLoader
        :loading="loading"
        :done="done"
        :error="error"
        :empty="items.length === 0"
        :empty-text="$t('chat.empty')"
        @load="loadMore"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { onActivated, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import UserAvatar from '@/components/common/UserAvatar.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { useFeed } from '@/lib/useFeed'
import { formatDate, formatFullDate } from '@/lib/format'
import { convoTitle, isChatPermissionError, isGroup, lastMessageAt, lastMessagePreview, otherMembers, useChatAgent } from '@/lib/chat'
import type { ConvoView } from '@/lib/chat'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'

// デッキのチャットの列 (#165)。承認済みの会話を新しい順に出し、押すと会話を開く。既読にはしない
const { t, locale } = useI18n()
const accounts = useAccountsStore()
const bsky = useBskyStore()
const body = ref<HTMLElement | null>(null)
const unavailable = ref(bsky.chatUnavailable)

const { items, loading, done, error, loadMore, reset } = useFeed<ConvoView>(
  async (cursor) => {
    try {
      const { data } = await useChatAgent().chat.bsky.convo.listConvos({ cursor, limit: 30, status: 'accepted' })
      return { items: data.convos, cursor: data.cursor }
    } catch (e) {
      if (isChatPermissionError(e)) {
        unavailable.value = true
        bsky.chatUnavailable = true
        return { items: [] }
      }
      throw e
    }
  },
  { keyOf: (c) => c.id },
)

function avatarMembers(c: ConvoView) {
  const others = otherMembers(c, accounts.activeDid)
  return (others.length ? others : c.members).slice(0, isGroup(c) ? 2 : 1)
}

function previewText(c: ConvoView): string {
  const preview = lastMessagePreview(c)
  if (!preview) return t('chat.noMessages')
  if (preview.system) return t('chat.systemMessage')
  if (preview.deleted) return t('chat.deletedMessage')
  const mine = preview.senderDid === accounts.activeDid
  return mine ? t('chat.youPrefix', { text: preview.text }) : preview.text
}

function reload() {
  body.value?.scrollTo({ top: 0 })
  return reset()
}

let mounted = false
onMounted(async () => {
  if (!unavailable.value) await loadMore()
  mounted = true
})
// 会話から戻ってきたときは、最後のメッセージや未読数が変わっているので取り直す
onActivated(() => {
  if (mounted && !unavailable.value) reset()
})

defineExpose({ reload })
</script>

<style scoped>
.deck-chat {
  list-style: none;
  margin: 0;
  padding: 0;
}

.deck-chat__unavailable {
  padding: 24px 16px;
}

.deck-chat__convo {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dads-divider);
  color: inherit !important;
  text-decoration: none !important;
}

.deck-chat__convo:hover {
  background: rgb(0 0 0 / 3%);
}

.deck-chat__avatars {
  display: flex;
  flex-shrink: 0;
  width: 36px;
}

.deck-chat__avatars > * + * {
  margin-left: -16px;
  margin-top: 10px;
}

.deck-chat__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.deck-chat__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.deck-chat__title {
  flex: 1;
  min-width: 0;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deck-chat__time {
  flex-shrink: 0;
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
}

.deck-chat__preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dads-text-sub);
}

.deck-chat__preview--unread {
  font-weight: 700;
  color: inherit;
}
</style>
