<template>
  <v-app>
    <a href="#main" class="skip-link">{{ $t('nav.skip') }}</a>

    <v-app-bar flat density="comfortable" class="app-bar" :style="accentStyle">
      <v-app-bar-nav-icon v-if="!mdAndUp" :aria-label="$t('nav.menu')" @click="drawer = !drawer" />
      <v-app-bar-title>
        <router-link :to="{ name: accounts.isLoggedIn ? 'home' : 'login' }" class="app-bar__brand"><BrandLogo /> redocean</router-link>
      </v-app-bar-title>
      <template #append>
        <!-- スマートフォンでは検索・通知は下部ナビにあるため、ヘッダーには出さない -->
        <template v-if="accounts.isLoggedIn && mdAndUp">
          <v-btn icon="mdi-magnify" variant="text" :to="{ name: 'search' }" :aria-label="$t('nav.search')" />
          <v-btn
            icon
            variant="text"
            :to="{ name: 'notification' }"
            :aria-label="bsky.unreadCount ? $t('notification.unread', { n: bsky.unreadCount }) : $t('nav.notifications')"
          >
            <v-badge v-if="bsky.unreadCount" :content="bsky.unreadCount > 99 ? '99+' : bsky.unreadCount" color="error">
              <v-icon icon="mdi-bell-outline" />
            </v-badge>
            <v-icon v-else icon="mdi-bell-outline" />
          </v-btn>
        </template>
        <AccountMenu v-if="accounts.accounts.length" />
      </template>
    </v-app-bar>

    <v-navigation-drawer
      :model-value="mdAndUp || drawer"
      :permanent="mdAndUp"
      :temporary="!mdAndUp"
      :location="drawerLocation"
      width="264"
      @update:model-value="(v) => (drawer = v)"
    >
      <AppNav />
    </v-navigation-drawer>

    <v-main id="main" tabindex="-1">
      <!-- 起動時、最初の画面が決まるまで (セッションの再開・設定の読み込み) -->
      <div v-if="booting" class="d-flex justify-center pa-8">
        <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
      </div>
      <router-view v-slot="{ Component, route: r }">
        <keep-alive :key="accounts.activeDid ?? 'guest'" :max="10" :include="cachedViews">
          <component :is="Component" :key="r.fullPath" />
        </keep-alive>
      </router-view>
    </v-main>

    <v-btn
      v-if="accounts.isLoggedIn && route.meta.fab"
      :to="{ name: 'post' }"
      icon="mdi-pencil"
      color="primary"
      size="large"
      class="compose-fab"
      :class="`compose-fab--${settings.handed}`"
      :aria-label="$t('compose.title.post')"
    />

    <v-bottom-navigation v-if="accounts.isLoggedIn && !mdAndUp" grow :aria-label="$t('nav.main')">
      <v-btn :to="{ name: 'home' }"
        ><v-icon icon="mdi-home-outline" /><span class="bottom-nav__label">{{ $t('nav.short.home') }}</span></v-btn
      >
      <v-btn :to="{ name: 'search' }"
        ><v-icon icon="mdi-magnify" /><span class="bottom-nav__label">{{ $t('nav.short.search') }}</span></v-btn
      >
      <v-btn
        v-if="settings.features.chat"
        :to="{ name: 'chat' }"
        :aria-label="bsky.chatUnread ? $t('chat.unreadConvos', { n: bsky.chatUnread }) : undefined"
      >
        <v-badge v-if="bsky.chatUnread" dot color="error"><v-icon icon="mdi-message-outline" /></v-badge>
        <v-icon v-else icon="mdi-message-outline" />
        <span class="bottom-nav__label">{{ $t('nav.short.chat') }}</span>
      </v-btn>
      <v-btn :to="{ name: 'notification' }" :aria-label="bsky.unreadCount ? $t('notification.unread', { n: bsky.unreadCount }) : undefined">
        <v-badge v-if="bsky.unreadCount" dot color="error"><v-icon icon="mdi-bell-outline" /></v-badge>
        <v-icon v-else icon="mdi-bell-outline" />
        <span class="bottom-nav__label">{{ $t('nav.short.notifications') }}</span>
      </v-btn>
      <v-btn :to="{ name: 'profile' }" exact
        ><v-icon icon="mdi-account-outline" /><span class="bottom-nav__label">{{ $t('nav.short.profile') }}</span></v-btn
      >
    </v-bottom-navigation>

    <KeyboardShortcuts v-if="accounts.isLoggedIn && settings.features.keyboardShortcuts" />
    <!-- 進行中の処理の知らせ (動画の保存など)。終わるまで出し続け、失敗したら替える (#274) -->
    <v-snackbar
      v-if="notice"
      :key="notice.id"
      :model-value="Boolean(currentNotice)"
      :timeout="notice.failed && visibility === 'visible' ? 8000 : -1"
      :color="notice.failed ? 'error' : 'info'"
      location="top right"
      :text="notice.text"
      @update:model-value="closeNotice(notice.id)"
    >
      <template v-if="!notice.failed" #prepend><v-progress-circular indeterminate size="24" width="3" aria-hidden="true" /></template>
    </v-snackbar>
    <v-snackbar-queue v-model="toastQueue" location="top right" :data-below="currentNotice ? '' : undefined" />
    <SaveFileDialog v-if="IS_IOS_APP" />
  </v-app>
</template>

<script setup lang="ts">
import SaveFileDialog from '@/components/common/SaveFileDialog.vue'
import { IS_IOS_APP } from '@/lib/platform'
import { computed, ref, shallowRef, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDocumentVisibility } from '@vueuse/core'
import { useDisplay, useLocale } from 'vuetify'
import { useI18n } from 'vue-i18n'
import AppNav from '@/components/layout/AppNav.vue'
import BrandLogo from '@/components/layout/BrandLogo.vue'
import AccountMenu from '@/components/layout/AccountMenu.vue'
import KeyboardShortcuts from '@/components/layout/KeyboardShortcuts.vue'
import { closeNotice, currentNotice, toastQueue, useToast } from '@/common/toast'
import type { Notice } from '@/common/toast'
import { useNotificationPoller } from '@/lib/useNotificationPoller'
import { useMuteExpiry } from '@/lib/mutes'
import { useHiddenRepostersSync } from '@/lib/repostFilter'
import { useScheduledPoster } from '@/lib/useScheduledPosts'
import { useSettingsSync } from '@/lib/settingsSync'
import { useDeviceDataSync } from '@/lib/deviceSync'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { detectLocale, vuetifyLocaleOf } from '@/lang/locales'

const route = useRoute()
const router = useRouter()
const { mdAndUp } = useDisplay()
const { t, locale } = useI18n()
const vuetifyLocale = useLocale()
const accounts = useAccountsStore()
const bsky = useBskyStore()
const settings = useSettingsStore()
const drawer = ref(false)

// 最初の画面が決まるまで本文が空なので、待ちが長いときだけ読み込み中の印を出す (すぐ終わるときは、ちらつかせない)
const booting = ref(false)
const bootTimer = setTimeout(() => (booting.value = true), 300)
const endBoot = () => {
  clearTimeout(bootTimer)
  booting.value = false
}
router.isReady().then(endBoot, endBoot)

// 戻る操作で一覧のスクロール位置・取得済みデータを保つためにキャッシュする画面
const cachedViews = [
  'HomeView',
  'ProfileView',
  'NotificationView',
  'AllNotificationsView',
  'FeedView',
  'ActorListView',
  'SearchView',
  'ThreadView',
  'FeedDiscoverView',
  'DeckView',
]

const drawerLocation = computed(() => (settings.handed === 'left' ? 'left' : mdAndUp.value ? 'left' : 'right'))
const accentStyle = computed(() => {
  const color = settings.prefsFor(accounts.activeDid).color
  return color ? { borderBottom: `4px solid ${color}` } : null
})

useNotificationPoller()
// 期限付きミュートの解除 (redocean を開いている間のみ)
useMuteExpiry()
useHiddenRepostersSync()
// 予約投稿 (タブを開いている間だけ。設定でオフのときは何もしない)
useScheduledPoster()
// 設定の同期 (有効なアカウントのみ)
useSettingsSync()
// 端末だけのデータの同期 (#218。features.spaceDeviceSync がオンのときだけ)
useDeviceDataSync()

// 表示言語の反映
watchEffect(() => {
  const preferred = settings.locale ?? detectLocale(navigator.languages ?? [navigator.language])
  locale.value = preferred
  vuetifyLocale.current.value = vuetifyLocaleOf(preferred)
  document.documentElement.lang = preferred
})

// ページタイトル
watchEffect(() => {
  const key = route.meta.titleKey
  document.title = typeof key === 'string' ? `${t(key)} - redocean` : 'redocean'
})

// セッションが失効したらログイン画面へ戻す
const toast = useToast()
// 表示する知らせ。消えていく間に空にならないよう、終わっても残しておく
const notice = shallowRef<Notice>()
watch(currentNotice, (n) => {
  if (n) notice.value = n
})
// 別のタブを見ている間は、失敗の知らせを消さずに残す
const visibility = useDocumentVisibility()
watch(
  () => accounts.isLoggedIn,
  (loggedIn, before) => {
    if (before && !loggedIn && route.meta.auth) {
      bsky.reset()
      toast.info(t('login.expired'))
      router.push({ name: 'login', query: { redirect: route.fullPath } })
    }
  },
)

// 画面遷移時はモバイルのドロワーを閉じ、メイン領域へフォーカスを移す (スクリーンリーダー向け)
watch(
  () => route.fullPath,
  () => {
    if (!mdAndUp.value) drawer.value = false
  },
)
</script>
