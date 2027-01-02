<template>
  <div class="page">
    <PageHeader :title="$t('multiAccount.notifications.title')">
      <template v-if="enabled" #actions>
        <v-btn v-if="smAndUp" variant="text" prepend-icon="mdi-check-all" :loading="marking" :disabled="!hasUnread" @click="markAllSeen">
          {{ $t('multiAccount.notifications.markAllSeen') }}
        </v-btn>
        <v-btn
          v-else
          variant="text"
          icon="mdi-check-all"
          :loading="marking"
          :disabled="!hasUnread"
          :aria-label="$t('multiAccount.notifications.markAllSeen')"
          @click="markAllSeen"
        />
      </template>
    </PageHeader>

    <div v-if="!enabled" class="pa-4">
      <v-alert type="info" variant="tonal">
        {{ settings.features.allAccountNotifications ? $t('multiAccount.notifications.needTwo') : $t('multiAccount.notifications.off') }}
      </v-alert>
    </div>

    <template v-else>
      <!-- アカウントごとの未読の数 (取得に失敗したアカウントは理由と再読み込み) -->
      <section class="all-notif__accounts" :aria-labelledby="`${uid}-accounts`">
        <h2 :id="`${uid}-accounts`" class="sr-only">{{ $t('multiAccount.notifications.accountsLabel') }}</h2>
        <ul class="all-notif__account-list">
          <li v-for="a in signedIn" :key="a.did" class="all-notif__account">
            <v-avatar size="28" color="surface-variant" :style="ring(a.did)">
              <v-img v-if="a.avatar" :src="a.avatar" alt="" cover />
              <v-icon v-else icon="mdi-account" size="18" />
            </v-avatar>
            <span class="all-notif__account-name">@{{ a.handle }}</span>
            <template v-if="failedDids.has(a.did)">
              <span class="text-body-small text-error">{{ $t('multiAccount.notifications.failed') }}</span>
              <v-btn size="small" variant="text" :aria-label="$t('multiAccount.notifications.retry', { handle: a.handle })" @click="retry">
                {{ $t('common.retry') }}
              </v-btn>
            </template>
            <span v-else-if="typeof unread[a.did] === 'number' && unread[a.did]! > 0" class="all-notif__badge">
              {{ $t('multiAccount.notifications.unread', { n: unread[a.did]! > 99 ? '99+' : unread[a.did] }) }}
            </span>
            <span v-else-if="unread[a.did] === 0" class="text-body-small text-medium-emphasis">
              {{ $t('multiAccount.notifications.noUnread') }}
            </span>
          </li>
        </ul>
        <p class="text-body-small text-medium-emphasis ma-0">{{ $t('multiAccount.notifications.note') }}</p>
      </section>

      <article
        v-for="item in visible"
        :key="item.key"
        class="all-notif"
        :class="{ 'all-notif--unread': !item.n.isRead }"
        :style="accentOf(item.did)"
      >
        <!-- どのアカウント宛ての通知か -->
        <p class="all-notif__to text-body-small">
          <v-avatar size="18" color="surface-variant">
            <v-img v-if="accountOf(item.did)?.avatar" :src="accountOf(item.did)!.avatar" alt="" cover />
            <v-icon v-else icon="mdi-account" size="14" />
          </v-avatar>
          <span>{{ $t('multiAccount.notifications.forAccount', { handle: accountOf(item.did)?.handle ?? item.did }) }}</span>
        </p>
        <div class="all-notif__row">
          <v-icon :icon="notificationIcon(item.n.reason)" :color="notificationColor(item.n.reason)" class="all-notif__icon" />
          <div class="all-notif__body">
            <UserAvatar :profile="item.n.author" :size="32" />
            <p class="all-notif__text">
              <router-link :to="profileRoute(item.n.author.handle)" class="font-weight-bold">{{
                item.n.author.displayName || item.n.author.handle
              }}</router-link>
              {{ textOf(item.n.reason) }}
              <span class="text-medium-emphasis">
                ·
                <time :datetime="item.n.indexedAt" :title="formatFullDate(item.n.indexedAt, locale)">{{
                  formatDate(item.n.indexedAt, locale)
                }}</time></span
              >
            </p>
            <!-- 本文はモデレーション (ラベル・ミュートワード) を宛先のアカウントの設定で通す -->
            <ContentWarning v-if="subjectOf(item)" :ui="subjectUi(item)" :allow-filter="!isPostReason(item.n.reason)">
              <router-link :to="threadRoute(subjectOf(item)!.uri)" class="all-notif__subject">
                {{ recordOf(subjectOf(item)!)?.text || $t('notification.yourPost') }}
              </router-link>
            </ContentWarning>
            <!-- 宛先が表示中のアカウントでないときは、リンクを表示中のアカウントで開くことを示す -->
            <div v-if="item.did !== accounts.activeDid" class="all-notif__open-as">
              <span class="text-body-small">{{
                $t('multiAccount.notifications.openAsActive', { active: accounts.active?.handle ?? '' })
              }}</span>
              <v-btn
                size="small"
                variant="text"
                prepend-icon="mdi-account-switch-outline"
                :loading="switching === item.key"
                @click="switchAndOpen(item)"
              >
                {{ $t('multiAccount.notifications.switchAndOpen', { handle: accountOf(item.did)?.handle ?? item.did }) }}
              </v-btn>
            </div>
          </div>
        </div>
      </article>
      <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="items.length === 0" @load="loadMore" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, reactive, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { moderatePost } from '@atproto/api'
import type { ModerationOpts } from '@atproto/api'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import ContentWarning from '@/components/post/ContentWarning.vue'
import { agentFor } from '@/lib/agent'
import { activateAccount } from '@/lib/session'
import { uiOf } from '@/lib/moderation'
import { useCatchError } from '@/common/catchError'
import { useFeed } from '@/lib/useFeed'
import { formatDate, formatFullDate } from '@/lib/format'
import { profileRoute, threadRoute } from '@/lib/uri'
import { recordOf } from '@/lib/post'
import { hasMultipleAccounts, signedInAccounts } from '@/lib/multiAccount'
import { latestIndexedAt, NotificationMerger, totalUnread } from '@/lib/multiNotifications'
import { isPostReason, notificationColor, notificationIcon, urisToHydrate, visibleNotifications } from '@/lib/notificationItems'
import { useAccountsStore } from '@/stores/accounts'
import { fallbackModerationOpts, fetchPreferences, useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { useToast } from '@/common/toast'
import type { Notification, PostView } from '@/types'

const { t, locale } = useI18n()
const { smAndUp } = useDisplay()
const accounts = useAccountsStore()
const bsky = useBskyStore()
const settings = useSettingsStore()
const toast = useToast()
const uid = useId()
const router = useRouter()
const { catchError } = useCatchError()

const signedIn = computed(() => signedInAccounts(accounts.accounts))
const enabled = computed(() => settings.features.allAccountNotifications && hasMultipleAccounts(accounts.accounts))
const accountOf = (did: string) => accounts.accounts.find((a) => a.did === did)

function ring(did: string) {
  const color = settings.prefsFor(did).color
  return color ? { outline: `2px solid ${color}`, outlineOffset: '2px' } : null
}
/** アカウントの色 (設定していれば) を通知の左端に出す */
function accentOf(did: string) {
  const color = settings.prefsFor(did).color
  return color ? { borderInlineStart: `4px solid ${color}` } : null
}

const textOf = (reason: string) => {
  const key = `notification.reasons.${reason}`
  const text = t(key)
  return text === key ? t('notification.reasons.other') : text
}

interface Item {
  /** 宛先のアカウント */
  did: string
  key: string
  n: Notification
}

/**
 * 通知の対象の投稿 (投稿そのものの通知はその投稿、いいね・リポストは対象の自分の投稿)。
 * 宛先のアカウントから見た内容 (viewer・ラベル) なので、キーは `${did} ${uri}` でアカウントごとに分ける
 */
const posts = reactive<Record<string, PostView>>({})
const postKey = (did: string, uri: string) => `${did} ${uri}`
function subjectOf(item: Item): PostView | undefined {
  const uri = isPostReason(item.n.reason) ? item.n.uri : item.n.reasonSubject
  return uri ? posts[postKey(item.did, uri)] : undefined
}

/**
 * アカウントごとのモデレーションの設定 (ラベラー・ラベルの扱い・ミュートワード)。
 * 表示中のアカウントは読み込み済みの設定、それ以外は宛先のアカウントの preferences を読む。
 * 読めなかったときは、表示中のアカウントの設定で判定し、成人向けは必ず隠す
 */
const modOpts = reactive<Record<string, ModerationOpts>>({})
function optsFor(did: string): ModerationOpts {
  if (did === accounts.activeDid) return bsky.moderationOpts
  return modOpts[did] ?? fallbackModerationOpts(bsky.moderationOpts, did)
}
function subjectUi(item: Item) {
  const post = subjectOf(item)
  if (!post) return null
  try {
    return uiOf(moderatePost(post, optsFor(item.did)), 'contentList')
  } catch {
    return null
  }
}
/** 投稿そのものの通知 (返信・メンション・引用) で、隠す判定 (filter) のものは出さない (通知の画面と同じ) */
function isFiltered(item: Item): boolean {
  return isPostReason(item.n.reason) && Boolean(subjectUi(item)?.filter)
}

/** アカウントごとの未読の数 (null は取得できなかった) */
const unread = reactive<Record<string, number | null>>({})
const hasUnread = computed(() => totalUnread(unread) > 0 || items.value.some((i) => !i.n.isRead))
const failedDids = reactive(new Set<string>())

let merger: NotificationMerger<Item> | null = null

function createMerger() {
  failedDids.clear()
  return new NotificationMerger<Item>(
    signedIn.value.map((a) => ({
      id: a.did,
      fetch: async (cursor?: string) => {
        const agent = await agentFor(a.did)
        // 宛先のアカウントのモデレーションの設定 (ラベラーのヘッダーも設定されるので、投稿の取得より先に読む)
        if (a.did !== accounts.activeDid && !modOpts[a.did]) {
          try {
            const loaded = await fetchPreferences(agent)
            modOpts[a.did] = { userDid: a.did, prefs: loaded.prefs.moderationPrefs, labelDefs: loaded.labelDefs }
          } catch {
            // 読めなければ表示中のアカウントの設定で判定し、成人向けは隠す (optsFor)
          }
        }
        const { data } = await agent.listNotifications({ cursor, limit: 30 })
        // 投稿の内容は、宛先のアカウントで取得する (そのアカウントから見えるもの)
        const uris = urisToHydrate(data.notifications, (u) => Boolean(posts[postKey(a.did, u)]))
        for (let i = 0; i < uris.length; i += 25) {
          const res = await agent.getPosts({ uris: uris.slice(i, i + 25) })
          res.data.posts.forEach((p) => (posts[postKey(a.did, p.uri)] = p))
        }
        return { items: data.notifications.map((n) => ({ did: a.did, key: `${a.did} ${n.uri}`, n })), cursor: data.cursor }
      },
    })),
    (item) => item.n.indexedAt,
  )
}

const { items, loading, done, error, loadMore, reset } = useFeed<Item>(
  async (cursor) => {
    if (!enabled.value) return { items: [] }
    if (!cursor || !merger) merger = createMerger()
    const current = merger
    const list = await current.loadMore()
    // 読み直したあとに、古いまとめの結果を反映しない
    if (current !== merger) return { items: [], cursor: 'stale' }
    for (const f of current.failed) failedDids.add(f.id)
    return { items: list, cursor: current.done ? undefined : 'more' }
  },
  { keyOf: (i) => i.key },
)

// ミュート・ブロック中の相手 (宛先のアカウントから見た状態) は出さない。
// ログアウト・削除したアカウント宛ての通知は、読み直すまでの間も出さない
const visible = computed(() => {
  const dids = new Set(signedIn.value.map((a) => a.did))
  const shown = new Set(visibleNotifications(items.value.map((i) => i.n)))
  return items.value.filter((i) => dids.has(i.did) && shown.has(i.n) && !isFiltered(i))
})

/** ログイン中のアカウントの組 (変わったら読み直す) */
const signedInKey = computed(() => signedIn.value.map((a) => a.did).join(' '))
watch([enabled, signedInKey], ([on]) => {
  merger = null
  for (const did of Object.keys(modOpts)) if (!signedIn.value.some((a) => a.did === did)) delete modOpts[did]
  if (!on) return
  // 機能がオフ・アカウントが 1 つの状態で開いたあと、条件がそろったら読み込む
  void reset()
  void refreshUnread()
})

// 宛先のアカウントに切り替えて開く (投稿があればスレッド、なければ通知の相手のプロフィール)
const switching = ref<string | null>(null)
async function switchAndOpen(item: Item) {
  if (switching.value) return
  switching.value = item.key
  const subject = subjectOf(item)
  const to = subject ? threadRoute(subject.uri) : profileRoute(item.n.author.handle)
  try {
    await activateAccount(item.did)
    await router.push(to)
  } catch (e) {
    catchError(e)
  } finally {
    switching.value = null
  }
}

async function refreshUnread() {
  await Promise.all(
    signedIn.value.map(async (a) => {
      try {
        const { data } = await (await agentFor(a.did)).app.bsky.notification.getUnreadCount()
        unread[a.did] = data.count
      } catch {
        unread[a.did] = null
      }
    }),
  )
  for (const did of Object.keys(unread)) if (!signedIn.value.some((a) => a.did === did)) delete unread[did]
}

async function retry() {
  merger = null
  await reset()
  refreshUnread()
}

// 開いただけでは既読にしない (ほかのアカウントの通知を、知らないうちに既読にしないように)
const marking = ref(false)
async function markAllSeen() {
  if (marking.value) return
  marking.value = true
  try {
    let ok = true
    for (const a of signedIn.value) {
      // 読み込んだ (画面に出した) 中で一番新しい通知の時刻まで既読にする (まだ見ていない新着を既読にしない)
      const mine = items.value.filter((i) => i.did === a.did)
      const seenAt = latestIndexedAt(mine.map((i) => i.n.indexedAt))
      if (!seenAt) continue
      try {
        await (await agentFor(a.did)).updateSeenNotifications(seenAt)
        for (const i of mine) if (Date.parse(i.n.indexedAt) <= Date.parse(seenAt)) i.n.isRead = true
        if (a.did === accounts.activeDid) await bsky.refreshUnreadCount().catch(() => undefined)
      } catch {
        ok = false
        toast.error(t('multiAccount.notifications.markFailed', { handle: a.handle }))
      }
    }
    if (ok) toast.success(t('multiAccount.notifications.markedAllSeen'))
    await refreshUnread()
  } finally {
    marking.value = false
  }
}

let mounted = false
onMounted(async () => {
  if (!enabled.value) return
  refreshUnread()
  await loadMore()
  mounted = true
})
onActivated(() => {
  if (mounted && enabled.value) refreshUnread()
})
</script>

<style scoped>
.all-notif__accounts {
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.all-notif__account-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}

.all-notif__account {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
  max-width: 100%;
}

.all-notif__account-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.all-notif__badge {
  padding: 0 8px;
  border-radius: 12px;
  background: rgb(var(--v-theme-error));
  color: rgb(var(--v-theme-on-error));
  font-size: var(--font-size-14);
  font-weight: bold;
}

.all-notif {
  padding: 8px 16px 12px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.all-notif--unread {
  background: rgb(var(--v-theme-primary), 0.06);
}

.all-notif__to {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 4px;
  color: var(--dads-text-sub);
  overflow-wrap: anywhere;
}

.all-notif__row {
  display: flex;
  gap: 12px;
}

.all-notif__icon {
  width: 42px;
  flex-shrink: 0;
}

.all-notif__body {
  flex: 1;
  min-width: 0;
}

.all-notif__text {
  margin: 4px 0 0;
  overflow-wrap: anywhere;
}

.all-notif__open-as {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 8px;
  margin-top: 4px;
  color: var(--dads-text-sub);
}

.all-notif__open-as .v-btn {
  max-width: 100%;
  height: auto !important;
  min-height: 32px;
  white-space: normal;
}

.all-notif__open-as .v-btn :deep(.v-btn__content) {
  justify-content: flex-start;
  text-align: start;
  white-space: normal;
  overflow-wrap: anywhere;
}

.all-notif__text a {
  color: inherit;
}

.all-notif__subject {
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
  overflow-wrap: anywhere;
}
</style>
