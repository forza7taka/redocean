<template>
  <div class="page">
    <PageHeader :title="$t('chat.title')" :back="false">
      <template #actions>
        <!-- スマートフォンではアイコンだけのボタンにする (文字を隠すと余白だけが残るため) -->
        <v-btn
          v-if="smAndUp"
          variant="text"
          prepend-icon="mdi-account-multiple-plus-outline"
          :disabled="unavailable"
          @click="groupOpen = true"
        >
          {{ $t('chat.newGroup') }}
        </v-btn>
        <v-btn
          v-else
          variant="text"
          icon="mdi-account-multiple-plus-outline"
          :aria-label="$t('chat.newGroup')"
          :disabled="unavailable"
          @click="groupOpen = true"
        />
        <v-btn
          v-if="smAndUp"
          color="primary"
          variant="flat"
          prepend-icon="mdi-message-plus-outline"
          :disabled="unavailable"
          @click="newOpen = true"
        >
          {{ $t('chat.new') }}
        </v-btn>
        <v-btn
          v-else
          color="primary"
          variant="flat"
          icon="mdi-message-plus-outline"
          :aria-label="$t('chat.new')"
          :disabled="unavailable"
          @click="newOpen = true"
        />
      </template>
    </PageHeader>

    <!-- DM の権限がないアプリパスワードでログインしている場合 -->
    <v-alert v-if="unavailable" type="info" variant="tonal" class="ma-4" :title="$t('chat.unavailableTitle')">
      <p class="mb-2">{{ $t('chat.unavailable') }}</p>
      <a href="https://bsky.app/settings/app-passwords" target="_blank" rel="noopener noreferrer">{{ $t('chat.createAppPassword') }}</a>
    </v-alert>

    <template v-else>
      <v-tabs v-model="tab" :aria-label="$t('chat.tabsLabel')">
        <v-tab value="accepted">{{ $t('chat.accepted') }}</v-tab>
        <v-tab value="request">
          {{ $t('chat.requests') }}
          <v-badge v-if="requestUnread" :content="requestUnread" color="error" inline />
        </v-tab>
      </v-tabs>

      <ul class="convo-list">
        <li v-for="c in items" :key="c.id">
          <router-link :to="{ name: 'chatConvo', params: { convoId: c.id } }" class="convo">
            <span class="convo__avatars" aria-hidden="true">
              <UserAvatar
                v-for="m in avatarMembers(c)"
                :key="m.did"
                :profile="m"
                :size="avatarMembers(c).length > 1 ? 30 : 44"
                :link="false"
              />
            </span>
            <span class="convo__body">
              <span class="convo__head">
                <span class="convo__title">
                  <v-icon v-if="isGroup(c)" icon="mdi-account-group" size="16" class="mr-1" />
                  {{ convoTitle(c, accounts.activeDid) }}
                </span>
                <time
                  v-if="lastMessageAt(c)"
                  :datetime="lastMessageAt(c)"
                  :title="formatFullDate(lastMessageAt(c), locale)"
                  class="convo__time"
                  >{{ formatDate(lastMessageAt(c), locale) }}</time
                >
              </span>
              <span class="convo__preview" :class="{ 'convo__preview--unread': c.unreadCount > 0 }">
                {{ previewText(c) }}
              </span>
            </span>
            <v-icon v-if="c.muted" icon="mdi-bell-off-outline" size="18" :aria-label="$t('chat.muted')" />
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
        :empty-text="tab === 'request' ? $t('chat.noRequests') : $t('chat.empty')"
        @load="loadMore"
      />
    </template>

    <NewChatDialog v-model="newOpen" />
    <NewChatDialog v-model="groupOpen" group />
  </div>
</template>

<script setup lang="ts">
import { onActivated, onMounted, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import NewChatDialog from '@/components/chat/NewChatDialog.vue'
import { useFeed } from '@/lib/useFeed'
import { formatDate, formatFullDate } from '@/lib/format'
import { convoTitle, isChatPermissionError, isGroup, lastMessageAt, lastMessagePreview, otherMembers, useChatAgent } from '@/lib/chat'
import type { ConvoView } from '@/lib/chat'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'

type Tab = 'accepted' | 'request'

const { t, locale } = useI18n()
const { smAndUp } = useDisplay()
const accounts = useAccountsStore()
const bsky = useBskyStore()
const tab = ref<Tab>('accepted')
const unavailable = ref(bsky.chatUnavailable)
const requestUnread = ref(0)
const newOpen = ref(false)
const groupOpen = ref(false)

const { items, loading, done, error, loadMore, reset } = useFeed<ConvoView>(
  async (cursor) => {
    try {
      const { data } = await useChatAgent().chat.bsky.convo.listConvos({ cursor, limit: 30, status: tab.value })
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

async function loadRequestCount() {
  try {
    const { data } = await useChatAgent().chat.bsky.convo.getUnreadCounts({ includeGroupChats: true })
    requestUnread.value = data.unreadRequestConvos
  } catch {
    // 件数が取れなくても一覧は表示できる
  }
}

let mounted = false
onMounted(async () => {
  await loadMore()
  if (!unavailable.value) loadRequestCount()
  mounted = true
})
// 会話から戻ってきたときは未読数などを取り直す
onActivated(() => {
  if (mounted && !unavailable.value) {
    reset()
    loadRequestCount()
  }
})
watch(tab, () => reset())
</script>

<style scoped>
.convo-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.convo {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dads-divider);
  color: inherit !important;
  text-decoration: none !important;
}

.convo:hover {
  background: rgb(0 0 0 / 3%);
}

.convo__avatars {
  display: flex;
  flex-shrink: 0;
  width: 44px;
}

.convo__avatars > * + * {
  margin-left: -16px;
  margin-top: 14px;
}

.convo__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.convo__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.convo__title {
  flex: 1;
  min-width: 0;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.convo__time {
  flex-shrink: 0;
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
}

.convo__preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dads-text-sub);
}

.convo__preview--unread {
  color: var(--dads-text);
  font-weight: 700;
}
</style>
