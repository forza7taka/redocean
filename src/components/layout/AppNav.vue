<template>
  <nav :aria-label="$t('nav.main')">
    <v-list nav density="comfortable" class="app-nav" role="none">
      <template v-for="item in visibleItems" :key="item.name">
        <v-list-item
          v-if="!item.auth || accounts.isLoggedIn"
          :to="{ name: item.name }"
          :prepend-icon="item.icon"
          :title="$t(item.label)"
          :exact="item.exact"
        >
          <template v-if="item.name === 'notification' && bsky.unreadCount" #append>
            <v-badge
              :content="bsky.unreadCount > 99 ? '99+' : bsky.unreadCount"
              color="error"
              inline
              :aria-label="$t('notification.unread', { n: bsky.unreadCount })"
            />
          </template>
          <template v-else-if="item.name === 'chat' && bsky.chatUnread" #append>
            <v-badge :content="bsky.chatUnread" color="error" inline :aria-label="$t('chat.unreadConvos', { n: bsky.chatUnread })" />
          </template>
        </v-list-item>
      </template>
    </v-list>
  </nav>
</template>

<script setup lang="ts">
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { computed } from 'vue'

const accounts = useAccountsStore()
const settings = useSettingsStore()
const bsky = useBskyStore()

const items = [
  { name: 'home', icon: 'mdi-home-outline', label: 'nav.home', auth: true },
  { name: 'search', icon: 'mdi-magnify', label: 'nav.search', auth: true },
  { name: 'notification', icon: 'mdi-bell-outline', label: 'nav.notifications', auth: true },
  { name: 'chat', icon: 'mdi-message-outline', label: 'nav.chat', auth: true },
  { name: 'bookmarks', icon: 'mdi-bookmark-outline', label: 'nav.bookmarks', auth: true },
  { name: 'lists', icon: 'mdi-format-list-bulleted', label: 'lists.title', auth: true },
  { name: 'customFeed', icon: 'mdi-pound', label: 'nav.feeds', auth: true },
  { name: 'deck', icon: 'mdi-view-column-outline', label: 'deck.title', auth: true },
  { name: 'friends', icon: 'mdi-account-heart-outline', label: 'spaces.friends.title', auth: true },
  { name: 'groups', icon: 'mdi-account-group-outline', label: 'spaces.groups.title', auth: true },
  { name: 'popular', icon: 'mdi-fire', label: 'nav.popular', auth: true },
  { name: 'profile', icon: 'mdi-account-outline', label: 'nav.profile', auth: true, exact: true },
  { name: 'suggestions', icon: 'mdi-account-multiple-plus-outline', label: 'nav.suggestions', auth: true },
  { name: 'settings', icon: 'mdi-cog-outline', label: 'nav.settings' },
  { name: 'login', icon: 'mdi-account-switch-outline', label: 'nav.accounts' },
  { name: 'about', icon: 'mdi-information-outline', label: 'nav.about' },
  { name: 'privacypolicy', icon: 'mdi-shield-account-outline', label: 'nav.privacy' },
]
// 設定でオフにした機能はメニューから外す
const FEATURE_OF: Record<string, keyof typeof settings.features> = {
  chat: 'chat',
  bookmarks: 'bookmarks',
  popular: 'popular',
  suggestions: 'suggestions',
  lists: 'lists',
  deck: 'deck',
  friends: 'closeFriends',
  groups: 'sharedGroups',
}
const visibleItems = computed(() => items.filter((i) => !FEATURE_OF[i.name] || settings.features[FEATURE_OF[i.name]!]))
</script>
