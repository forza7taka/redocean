<template>
  <!-- いいね・リポスト・フォローなどの通知 1 件 (同じ投稿へのいいね等は、まとめて 1 件。#114) -->
  <div class="notification-group" :class="{ 'notification-group--unread': unread, 'notification-group--compact': compact }">
    <v-icon :icon="notificationIcon(group.reason)" :color="notificationColor(group.reason)" class="notification-group__icon" />
    <div class="notification-group__body">
      <UserAvatar v-if="!grouped" :profile="first" :size="32" />
      <!-- まとめた人のアイコン。押すと全員の一覧を開く -->
      <button
        v-else
        type="button"
        class="notification-group__avatars"
        aria-haspopup="dialog"
        :aria-label="$t('notification.group.showPeople', { n: group.authors.length })"
        @click="peopleOpen = true"
      >
        <UserAvatar v-for="a in avatars" :key="a.did" :profile="a" :size="32" :link="false" />
        <span v-if="moreAvatars > 0" class="notification-group__more" aria-hidden="true">+{{ moreAvatars }}</span>
      </button>
      <p class="notification-group__text">
        <template v-if="!grouped">
          <router-link :to="profileRoute(first.handle)" class="font-weight-bold">{{ nameOf(first) }}</router-link>
          {{ reasonText }}
        </template>
        <i18n-t v-else :keypath="`notification.group.${names.others > 0 ? 'many' : 'two'}.${group.reason}`" tag="span">
          <template #a>
            <router-link :to="profileRoute(names.shown[0]!.handle)" class="font-weight-bold">{{ nameOf(names.shown[0]!) }}</router-link>
          </template>
          <template #b>
            <router-link :to="profileRoute(names.shown[1]!.handle)" class="font-weight-bold">{{ nameOf(names.shown[1]!) }}</router-link>
          </template>
          <template #n>{{ names.others }}</template>
        </i18n-t>
        <span class="text-medium-emphasis">
          ·
          <time :datetime="group.latest.indexedAt" :title="formatFullDate(group.latest.indexedAt, locale)">{{
            formatDate(group.latest.indexedAt, locale)
          }}</time></span
        >
      </p>
      <router-link v-if="subject" :to="threadRoute(subject.uri)" class="notification-group__subject">
        {{ recordOf(subject)?.text || $t('notification.yourPost') }}
      </router-link>
    </div>
    <slot name="actions" />
    <!-- スマートフォンでは全画面にして、名前が切れすぎないようにする -->
    <v-dialog v-if="grouped" v-model="peopleOpen" max-width="480" :fullscreen="xs" scrollable>
      <v-card>
        <v-card-title class="notification-group__people-title">
          <span>{{ peopleTitle }}</span>
          <v-btn icon="mdi-close" variant="text" size="small" :aria-label="$t('common.close')" @click="peopleOpen = false" />
        </v-card-title>
        <v-divider />
        <v-card-text class="pa-0">
          <ActorItem v-for="a in group.authors" :key="a.did" :actor="a" />
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onDeactivated, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'
import UserAvatar from '@/components/common/UserAvatar.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import { formatDate, formatFullDate } from '@/lib/format'
import { profileRoute, threadRoute } from '@/lib/uri'
import { recordOf } from '@/lib/post'
import { groupNames, notificationColor, notificationIcon } from '@/lib/notificationItems'
import type { NotificationGroup } from '@/lib/notificationItems'
import type { Notification, PostView } from '@/types'

const props = defineProps<{
  group: NotificationGroup<Notification>
  /** 対象の投稿 (取得済みなら本文を出す) */
  subject?: PostView
  unread?: boolean
  /** デッキの列のように狭いところ (アイコンの幅を詰める) */
  compact?: boolean
}>()

const { t, locale } = useI18n()
const { xs } = useDisplay()
/** 一覧に並べるアイコンの数 (320px でも 1 行に収まる数) */
const MAX_AVATARS = 5

type Author = Notification['author']
const nameOf = (a: Author) => a.displayName || a.handle
const first = computed(() => props.group.authors[0]!)
const grouped = computed(() => props.group.authors.length > 1)
const names = computed(() => groupNames(props.group.authors))
const avatars = computed(() => props.group.authors.slice(0, MAX_AVATARS))
const moreAvatars = computed(() => props.group.authors.length - avatars.value.length)
const reasonText = computed(() => {
  const key = `notification.reasons.${props.group.reason}`
  const text = t(key)
  return text === key ? t('notification.reasons.other') : text
})
const peopleTitle = computed(() => t(`notification.group.people.${props.group.reason.startsWith('like') ? 'like' : 'repost'}`))

const peopleOpen = ref(false)
// 一覧から人のページへ移ったら閉じる (KeepAlive で画面が残るため)
onDeactivated(() => (peopleOpen.value = false))
</script>

<style scoped>
.notification-group {
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.notification-group--unread {
  background: rgb(var(--v-theme-primary), 0.06);
}

.notification-group__icon {
  width: 42px;
  flex-shrink: 0;
}

.notification-group--compact .notification-group__icon {
  width: 32px;
}

.notification-group__body {
  flex: 1;
  min-width: 0;
}

.notification-group__avatars {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px;
  margin: -3px;
  overflow: hidden;
  border: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
  border-radius: 20px;
  cursor: pointer;
}

.notification-group__avatars:hover {
  background: rgb(var(--v-theme-on-surface), 0.04);
}

.notification-group__more {
  padding: 0 4px;
  font-size: var(--font-size-14);
  white-space: nowrap;
}

.notification-group__text {
  margin: 4px 0 0;
  overflow-wrap: anywhere;
}

.notification-group__text a {
  color: inherit;
}

.notification-group__subject {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-top: 4px;
  color: inherit;
  opacity: 0.8;
  text-decoration: none;
  white-space: pre-wrap;
}

.notification-group__people-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
