<template>
  <div class="page chat-page">
    <PageHeader :title="convo ? convoTitle(convo, accounts.activeDid) : $t('chat.title')">
      <template v-if="convo" #actions>
        <v-menu>
          <template #activator="{ props: menuProps }">
            <v-btn v-bind="menuProps" icon="mdi-dots-vertical" variant="text" :aria-label="$t('chat.menu')" />
          </template>
          <v-list density="compact">
            <v-list-item
              v-if="isGroup(convo)"
              prepend-icon="mdi-account-group-outline"
              :title="isGroupOwner(convo, accounts.activeDid) ? $t('chat.group.manage') : $t('chat.members')"
              @click="membersOpen = true"
            />
            <v-list-item
              v-else-if="otherMembers(convo, accounts.activeDid)[0]"
              prepend-icon="mdi-account-outline"
              :title="$t('chat.viewProfile')"
              :to="profileRoute(otherMembers(convo, accounts.activeDid)[0].handle)"
            />
            <v-list-item
              :prepend-icon="convo.muted ? 'mdi-bell-outline' : 'mdi-bell-off-outline'"
              :title="convo.muted ? $t('chat.unmute') : $t('chat.mute')"
              @click="toggleMute"
            />
            <v-list-item prepend-icon="mdi-logout" base-color="error" :title="$t('chat.leave')" @click="leaveOpen = true" />
          </v-list>
        </v-menu>
      </template>
    </PageHeader>

    <div v-if="loadingConvo" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
    </div>
    <v-alert v-else-if="loadError" type="warning" variant="tonal" class="ma-4">{{ loadError }}</v-alert>
    <template v-else-if="convo">
      <!-- 承認前のメッセージリクエスト -->
      <v-alert v-if="convo.status === 'request'" type="info" variant="tonal" class="ma-4" :title="$t('chat.requestTitle')">
        <p class="mb-3">{{ $t('chat.requestHelp') }}</p>
        <div class="d-flex flex-wrap ga-2">
          <v-btn color="primary" variant="flat" :loading="busy" @click="accept">{{ $t('chat.accept') }}</v-btn>
          <v-btn variant="outlined" :disabled="busy" @click="leaveOpen = true">{{ $t('chat.decline') }}</v-btn>
        </div>
      </v-alert>

      <div class="chat-messages" role="log" :aria-label="$t('chat.messages')" aria-live="polite">
        <div v-if="cursor" class="d-flex justify-center py-2">
          <v-btn variant="text" :loading="loadingOlder" prepend-icon="mdi-chevron-up" @click="loadOlder">{{ $t('chat.loadOlder') }}</v-btn>
        </div>
        <p v-if="!messages.length && !loadingOlder" class="text-medium-emphasis text-center pa-6">{{ $t('chat.noMessages') }}</p>

        <template v-for="(m, i) in messages" :key="m.id">
          <div v-if="showDate(i)" class="chat-date" role="separator">{{ formatDay(m.sentAt) }}</div>

          <p v-if="m.$type === 'chat.bsky.convo.defs#systemMessageView'" class="chat-system">{{ systemText(m) }}</p>

          <div
            v-else
            class="chat-row"
            :class="{ 'chat-row--mine': m.sender.did === accounts.activeDid, 'chat-row--highlight': highlightId === m.id }"
            :data-message-id="m.id"
          >
            <UserAvatar
              v-if="m.sender.did !== accounts.activeDid"
              :profile="profiles.get(m.sender.did) ?? null"
              :size="32"
              class="chat-row__avatar"
              :class="{ 'chat-row__avatar--hidden': !showSender(i) }"
            />
            <div class="chat-bubble-wrap" tabindex="-1">
              <span v-if="isGroup(convo) && m.sender.did !== accounts.activeDid && showSender(i)" class="chat-sender">
                {{ nameOf(m.sender.did) }}
              </span>
              <div v-if="m.$type === 'chat.bsky.convo.defs#deletedMessageView'" class="chat-bubble chat-bubble--deleted">
                {{ $t('chat.deletedMessage') }}
              </div>
              <div v-else class="chat-bubble" :class="{ 'chat-bubble--mine': m.sender.did === accounts.activeDid }">
                <ChatReplyQuote
                  v-if="replyOf(m)"
                  :preview="replyOf(m)!"
                  :name="replyName(replyOf(m)!)"
                  :mine="m.sender.did === accounts.activeDid"
                  @jump="jumpToMessage"
                />
                <RichTextView v-if="m.text" :text="m.text" :facets="m.facets" />
                <template v-if="m.embed && m.embed.$type === 'app.bsky.embed.record#view'">
                  <div v-if="isEmbedGuarded(m)" class="chat-embed-guard">
                    <v-icon icon="mdi-image-off-outline" size="small" aria-hidden="true" />
                    <span>{{ $t('chat.embedHidden') }}</span>
                    <v-btn size="small" variant="outlined" @click="revealEmbed(m.id)">{{ $t('chat.showEmbed') }}</v-btn>
                  </div>
                  <PostEmbed v-else :embed="m.embed" />
                </template>
              </div>
              <div v-if="m.$type === 'chat.bsky.convo.defs#messageView' && m.reactions?.length" class="chat-reactions">
                <button
                  v-for="r in groupReactions(m)"
                  :key="r.value"
                  type="button"
                  class="chat-reaction"
                  :class="{ 'chat-reaction--mine': r.mine }"
                  :aria-pressed="r.mine"
                  :aria-label="$t('chat.reactionCount', { emoji: r.value, n: r.count })"
                  @click="toggleReaction(m, r.value)"
                >
                  {{ r.value }} {{ r.count }}
                </button>
              </div>
              <span class="chat-meta">
                <time :datetime="m.sentAt" :title="formatFullDate(m.sentAt, locale)">{{ formatTime(m.sentAt) }}</time>
                <v-menu v-if="m.$type === 'chat.bsky.convo.defs#messageView'">
                  <template #activator="{ props: menuProps }">
                    <v-btn
                      v-bind="menuProps"
                      icon="mdi-dots-horizontal"
                      size="x-small"
                      variant="text"
                      :aria-label="$t('chat.messageMenu')"
                    />
                  </template>
                  <v-card>
                    <div class="d-flex pa-1" role="group" :aria-label="$t('chat.react')">
                      <v-btn
                        v-for="emoji in QUICK_REACTIONS"
                        :key="emoji"
                        variant="text"
                        size="small"
                        :aria-label="emoji"
                        @click="toggleReaction(m, emoji)"
                      >
                        {{ emoji }}
                      </v-btn>
                    </div>
                    <v-list density="compact">
                      <v-list-item v-if="!locked" prepend-icon="mdi-reply" :title="$t('chat.reply')" @click="startReply(m)" />
                      <v-list-item prepend-icon="mdi-content-copy" :title="$t('post.copyText')" @click="copyText(m.text)" />
                      <v-list-item prepend-icon="mdi-delete-outline" :title="$t('chat.deleteForMe')" @click="deleteForMe(m)" />
                      <v-list-item
                        v-if="m.sender.did !== accounts.activeDid"
                        prepend-icon="mdi-flag-outline"
                        :title="$t('report.titleMessage')"
                        @click="reportMessage(m)"
                      />
                    </v-list>
                  </v-card>
                </v-menu>
              </span>
            </div>
          </div>
        </template>
        <div ref="bottomEl" />
      </div>

      <form class="chat-composer" @submit.prevent="send">
        <p v-if="locked" class="text-medium-emphasis ma-0 pa-2">{{ $t('chat.locked') }}</p>
        <div v-if="!locked && replyTarget" class="chat-composer__reply">
          <v-icon icon="mdi-reply" size="small" aria-hidden="true" />
          <div class="chat-composer__reply-body">
            <span class="chat-composer__reply-label">{{ $t('chat.replyingTo', { name: nameOf(replyTarget.sender.did) }) }}</span>
            <span class="chat-composer__reply-text">{{ excerpt(replyTarget.text) || $t('chat.replyEmbedOnly') }}</span>
          </div>
          <v-btn icon="mdi-close" size="small" variant="text" :aria-label="$t('chat.cancelReply')" @click="cancelReply" />
        </div>
        <div v-if="!locked" class="chat-composer__row">
          <label :for="inputId" class="sr-only">{{ $t('chat.messageLabel') }}</label>
          <v-textarea
            :id="inputId"
            v-model="text"
            :placeholder="$t('chat.placeholder')"
            rows="1"
            max-rows="6"
            auto-grow
            hide-details
            density="comfortable"
            class="chat-composer__input"
            @keydown.enter.exact="onEnter"
          />
          <EmojiAutocomplete v-if="settings.features.emojiAutocomplete" v-model="text" :input-id="inputId" placement="above" :limit="5" />
          <span v-if="remaining < 100" class="chat-composer__counter" :class="{ 'text-error': remaining < 0 }">{{ remaining }}</span>
          <v-btn
            type="submit"
            color="primary"
            variant="flat"
            icon="mdi-send"
            :loading="sending"
            :disabled="!canSend"
            :aria-label="$t('chat.send')"
          />
        </div>
      </form>
    </template>

    <v-dialog v-model="leaveOpen" max-width="420">
      <v-card :title="$t('chat.leaveTitle')" :text="ownerLeaveNotice ? $t('chat.leaveConfirmOwner') : $t('chat.leaveConfirm')">
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="leaveOpen = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" :loading="busy" @click="leave">{{ $t('chat.leave') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <GroupMembersDialog v-if="convo && isGroup(convo)" v-model="membersOpen" :convo="convo" @updated="onGroupUpdated" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onDeactivated, onMounted, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useClipboard, useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { RichText } from '@atproto/api'
import type { ChatBskyConvoDefs } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import RichTextView from '@/components/post/RichTextView.vue'
import PostEmbed from '@/components/post/PostEmbed.vue'
import EmojiAutocomplete from '@/components/post/EmojiAutocomplete.vue'
import ChatReplyQuote from '@/components/chat/ChatReplyQuote.vue'
import GroupMembersDialog from '@/components/chat/GroupMembersDialog.vue'
import { useAgent } from '@/lib/agent'
import {
  buildMessageInput,
  canReplyTo,
  convoTitle,
  excerpt,
  groupInfo,
  isGroup,
  isGroupOwner,
  MAX_MESSAGE_GRAPHEMES,
  mustLockBeforeLeave,
  otherMembers,
  QUICK_REACTIONS,
  replyPreview,
  shouldGuardChatEmbed,
  useChatAgent,
} from '@/lib/chat'
import type { ChatItem, ChatMember, ConvoView, MessageView, ReplyPreview } from '@/lib/chat'
import { paramString, profileRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { formatFullDate } from '@/lib/format'
import { asError } from '@/types'

const POLL_INTERVAL = 5000
/** 返信先へ移動するとき、見つからなければ古いメッセージを何ページまで読み込むか (#178) */
const MAX_JUMP_PAGES = 5

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const accounts = useAccountsStore()
const bsky = useBskyStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const toast = useToast()
const { copy } = useClipboard({ legacy: true })
const inputId = useId()

// KeepAlive で会話ごとにインスタンスが分かれるため、ID は生成時に一度だけ読む
const convoId = paramString(route.params.convoId)
const convo = ref<ConvoView | null>(null)
const messages = ref<ChatItem[]>([])
const cursor = ref<string | undefined>(undefined)
const profiles = ref(new Map<string, ChatMember>())
const loadingConvo = ref(true)
const loadingOlder = ref(false)
const loadError = ref('')
const text = ref('')
const sending = ref(false)
const busy = ref(false)
const leaveOpen = ref(false)
const membersOpen = ref(false)
// フォローしていない相手からの画像・動画入りの埋め込みを隠す (TODO #97)。表示したメッセージは覚えておく
const revealedEmbeds = ref(new Set<string>())
function isEmbedGuarded(m: MessageView): boolean {
  if (!settings.features.chatEmbedGuard || revealedEmbeds.value.has(m.id)) return false
  return shouldGuardChatEmbed(m.sender.did, accounts.activeDid, profiles.value.get(m.sender.did), m.embed)
}
function revealEmbed(id: string) {
  revealedEmbeds.value = new Set(revealedEmbeds.value).add(id)
}
const bottomEl = ref<HTMLElement | null>(null)

const locked = computed(() => {
  const group = convo.value ? groupInfo(convo.value) : null
  return Boolean(group && group.lockStatus !== 'unlocked')
})
const remaining = computed(() => MAX_MESSAGE_GRAPHEMES - new RichText({ text: text.value }).graphemeLength)
const canSend = computed(() => !sending.value && text.value.trim().length > 0 && remaining.value >= 0 && !locked.value)

function rememberProfiles(list: ChatMember[] | undefined) {
  for (const p of list ?? []) profiles.value.set(p.did, p)
}

const nameOf = (did: string) => {
  const p = profiles.value.get(did)
  return p ? p.displayName || p.handle : did
}

/** 表示対象の種類だけに絞り、古い順に並べる (API は新しい順で返す) */
function normalize(list: { $type: string }[]): ChatItem[] {
  const known = ['chat.bsky.convo.defs#messageView', 'chat.bsky.convo.defs#deletedMessageView', 'chat.bsky.convo.defs#systemMessageView']
  return (list.filter((m) => known.includes(m.$type)) as ChatItem[]).slice().reverse()
}

/** 新着・更新 (リアクション等) を反映する。既存のメッセージは置き換え、未知のものは末尾に追加 */
function merge(incoming: ChatItem[]) {
  const byId = new Map(messages.value.map((m, i) => [m.id, i]))
  const added: ChatItem[] = []
  for (const m of incoming) {
    const i = byId.get(m.id)
    if (i === undefined) added.push(m)
    else messages.value[i] = m
  }
  if (added.length) messages.value.push(...added)
  return added.length
}

function isNearBottom() {
  return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 200
}

async function scrollToBottom() {
  await nextTick()
  bottomEl.value?.scrollIntoView({ block: 'end' })
}

async function markRead() {
  try {
    const { data } = await useChatAgent().chat.bsky.convo.updateRead({ convoId })
    convo.value = data.convo
    bsky.refreshChatUnread()
  } catch {
    // 既読化の失敗は表示に影響しない
  }
}

async function load() {
  loadingConvo.value = true
  loadError.value = ''
  try {
    const chat = useChatAgent()
    const [{ data: c }, { data: m }] = await Promise.all([
      chat.chat.bsky.convo.getConvo({ convoId }),
      chat.chat.bsky.convo.getMessages({ convoId, limit: 50 }),
    ])
    convo.value = c.convo
    rememberProfiles(c.convo.members)
    rememberProfiles(m.relatedProfiles)
    messages.value = normalize(m.messages)
    cursor.value = m.cursor
    loadingConvo.value = false
    await scrollToBottom()
    if (c.convo.status !== 'request') markRead()
  } catch (e) {
    loadError.value = asError(e).message ?? String(e)
    loadingConvo.value = false
  }
}

// 読み込み中の古いメッセージ (重ねて呼ばれたら同じ読み込みを待つ)
let olderPromise: Promise<boolean> | null = null

/** 古いメッセージを 1 ページ読み込む。読み込めたら true、失敗・続きがなければ false */
function loadOlder(): Promise<boolean> {
  if (olderPromise) return olderPromise
  if (!cursor.value) return Promise.resolve(false)
  const from = cursor.value
  olderPromise = (async () => {
    loadingOlder.value = true
    try {
      const { data } = await useChatAgent().chat.bsky.convo.getMessages({ convoId, limit: 50, cursor: from })
      rememberProfiles(data.relatedProfiles)
      const known = new Set(messages.value.map((m) => m.id))
      messages.value = [...normalize(data.messages).filter((m) => !known.has(m.id)), ...messages.value]
      cursor.value = data.cursor
      return true
    } catch (e) {
      catchError(e)
      return false
    } finally {
      loadingOlder.value = false
      olderPromise = null
    }
  })()
  return olderPromise
}

/** 定期的に最新のメッセージを取得する (表示中のみ) */
async function poll() {
  if (!convo.value || sending.value) return
  try {
    const { data } = await useChatAgent().chat.bsky.convo.getMessages({ convoId, limit: 30 })
    rememberProfiles(data.relatedProfiles)
    const follow = isNearBottom()
    const added = merge(normalize(data.messages))
    if (added) {
      if (follow) scrollToBottom()
      if (convo.value.status !== 'request') markRead()
    }
  } catch {
    // 次回再試行
  }
}

const visibility = useDocumentVisibility()
const { pause, resume } = useIntervalFn(() => visibility.value === 'visible' && poll(), POLL_INTERVAL, { immediate: false })
let mounted = false
onMounted(async () => {
  await load()
  resume()
  mounted = true
})
onActivated(() => {
  if (!mounted) return
  resume()
  poll()
})
onDeactivated(pause)

/** Enter で送信 (Shift+Enter は改行)。日本語入力の変換確定の Enter では送らない */
function onEnter(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  send()
}

// ---- 返信 (#178) ----
const replyTarget = ref<MessageView | null>(null)
const highlightId = ref<string | null>(null)
let highlightTimer: ReturnType<typeof setTimeout> | undefined
let jumping = false

const replyOf = (m: MessageView) => replyPreview(m.replyTo)
function replyName(p: ReplyPreview): string | null {
  return p.kind === 'message' ? nameOf(p.senderDid) : null
}

function focusInput() {
  // メニューが閉じてフォーカスを戻し終えてから入力欄へ移す
  setTimeout(() => document.getElementById(inputId)?.focus(), 50)
}

/** メッセージを通報する画面へ。本文は URL に入れず、画面の移動に添える */
function reportMessage(m: MessageView) {
  void router.push({
    name: 'reportMessage',
    params: { did: m.sender.did, convoId, messageId: m.id },
    state: { messageText: m.text },
  })
}

function startReply(m: MessageView) {
  if (locked.value || !canReplyTo(m)) return
  replyTarget.value = m
  focusInput()
}

function cancelReply() {
  replyTarget.value = null
  focusInput()
}

// 返信先が自分の画面から削除された・削除済みに変わったときは、返信をやめる
watch(
  () => replyTarget.value && messages.value.find((x) => x.id === replyTarget.value?.id)?.$type,
  (type) => {
    if (replyTarget.value && type !== 'chat.bsky.convo.defs#messageView') replyTarget.value = null
  },
)

function findMessageEl(id: string): HTMLElement | null {
  const row = document.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(id)}"]`)
  return row?.querySelector<HTMLElement>('.chat-bubble-wrap') ?? null
}

/** 返信先のメッセージへ移動する。読み込んでいなければ古いメッセージを少しずつ読み込んで探す */
async function jumpToMessage(id: string) {
  if (jumping) return
  jumping = true
  try {
    let el = findMessageEl(id)
    let pages = 0
    while (!el && cursor.value && pages < MAX_JUMP_PAGES) {
      // 利用者が押した読み込みの途中なら、それを待つ (回数には数えない)
      const ownLoad = !olderPromise
      if (!(await loadOlder())) return // 失敗はトーストで知らせ済み。続けて読まない
      if (ownLoad) pages++
      await nextTick()
      el = findMessageEl(id)
    }
    if (!el) {
      toast.info(t('chat.replyNotFound'))
      return
    }
    el.scrollIntoView({ block: 'center' })
    el.focus({ preventScroll: true })
    highlightId.value = id
    clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => (highlightId.value = null), 2000)
  } finally {
    jumping = false
  }
}

async function send() {
  if (!canSend.value) return
  sending.value = true
  // 送信中に返信先を変えられても、押したときの返信先で送る
  const target = replyTarget.value
  try {
    const rt = new RichText({ text: text.value.trim() })
    // メンション・リンク・ハッシュタグを facets にする (メンションは DID に解決)
    await rt.detectFacets(useAgent())
    const message = buildMessageInput(rt.text, rt.facets, target?.id)
    const { data } = await useChatAgent().chat.bsky.convo.sendMessage({ convoId, message })
    // 返信先の表示はサーバの返す replyTo を使う。なければ選んだメッセージで補う (入れ子の返信先・リアクションは除く)
    let replyTo = data.replyTo
    if (!replyTo && target) {
      const { id, rev, text: parentText, facets, embed, sender, sentAt } = target
      replyTo = { id, rev, text: parentText, facets, embed, sender, sentAt, $type: 'chat.bsky.convo.defs#messageView' }
    }
    merge([{ ...data, replyTo, $type: 'chat.bsky.convo.defs#messageView' }])
    text.value = ''
    if (target && replyTarget.value?.id === target.id) replyTarget.value = null
    // メッセージを送ると、リクエストは承認済みになる
    if (convo.value?.status === 'request') convo.value = { ...convo.value, status: 'accepted' }
    scrollToBottom()
  } catch (e) {
    const err = asError(e)
    if (err.error === 'ReplyTargetNotFound') {
      // 返信先が消された・会話にない: 返信をやめ、本文は残してもう一度送れるようにする
      if (target && replyTarget.value?.id === target.id) replyTarget.value = null
      toast.error(t('chat.replyTargetNotFound'))
    } else {
      toast.error(err.error === 'ConvoLocked' ? t('chat.locked') : (err.message ?? String(e)))
    }
  } finally {
    sending.value = false
  }
}

async function accept() {
  busy.value = true
  try {
    await useChatAgent().chat.bsky.convo.acceptConvo({ convoId })
    if (convo.value) convo.value = { ...convo.value, status: 'accepted' }
    markRead()
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
}

// 作成者向けの退出の確認を出すか (#156): 作成者と分かっているとき、または退出が OwnerCannotLeave で拒否されたとき
const ownerLeaveRejected = ref(false)
const ownerLeaveNotice = computed(
  () => ownerLeaveRejected.value || Boolean(convo.value && mustLockBeforeLeave(convo.value, accounts.activeDid)),
)

/** ロックしたことを画面に反映する (入力欄を閉じ、もう一度ロックしようとしないように) */
function markLocked() {
  const c = convo.value
  const group = c ? groupInfo(c) : null
  if (c && group) convo.value = { ...c, kind: { ...group, lockStatus: 'locked' } } as typeof c
}

async function leave() {
  busy.value = true
  try {
    const chat = useChatAgent()
    // 作成者はロックしてからでないと抜けられない (#156。leaveConvo の OwnerCannotLeave)。
    // ロックは残ったメンバーにも及び元に戻せないため、まず普通に抜けてみて、拒否されたときだけ、
    // 作成者向けの確認を見てもらったうえでロックする
    const confirmedOwner = ownerLeaveNotice.value
    try {
      await chat.chat.bsky.convo.leaveConvo({ convoId })
    } catch (e) {
      if (asError(e).error !== 'OwnerCannotLeave') throw e
      if (!confirmedOwner) {
        // 作成者だと分からなかった場合: 確認の文言を作成者向けに替えて、もう一度押してもらう
        ownerLeaveRejected.value = true
        return
      }
      await chat.chat.bsky.convo.lockConvo({ convoId }).catch((le) => {
        // 別の端末などで先にロックされていた場合はそのまま抜ける
        if (asError(le).error !== 'ConvoLocked') throw le
      })
      markLocked()
      await chat.chat.bsky.convo.leaveConvo({ convoId })
    }
    leaveOpen.value = false
    toast.success(t('chat.left'))
    router.replace({ name: 'chat' })
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
}

/** グループの管理 (#205) の結果を反映する (名前・ロック・メンバー数) */
function onGroupUpdated(c: ConvoView) {
  if (c.id !== convoId) return
  convo.value = c
  rememberProfiles(c.members)
}

async function toggleMute() {
  if (!convo.value) return
  try {
    const chat = useChatAgent()
    const { data } = convo.value.muted
      ? await chat.chat.bsky.convo.unmuteConvo({ convoId })
      : await chat.chat.bsky.convo.muteConvo({ convoId })
    convo.value = data.convo
    toast.success(t(data.convo.muted ? 'chat.mutedToast' : 'chat.unmutedToast'))
  } catch (e) {
    catchError(e)
  }
}

function groupReactions(m: MessageView) {
  const map = new Map<string, { value: string; count: number; mine: boolean }>()
  for (const r of m.reactions ?? []) {
    const entry = map.get(r.value) ?? { value: r.value, count: 0, mine: false }
    entry.count++
    if (r.sender.did === accounts.activeDid) entry.mine = true
    map.set(r.value, entry)
  }
  return [...map.values()]
}

async function toggleReaction(m: MessageView, value: string) {
  const mine = (m.reactions ?? []).some((r) => r.value === value && r.sender.did === accounts.activeDid)
  try {
    const chat = useChatAgent()
    const { data } = mine
      ? await chat.chat.bsky.convo.removeReaction({ convoId, messageId: m.id, value })
      : await chat.chat.bsky.convo.addReaction({ convoId, messageId: m.id, value })
    merge([{ ...data.message, $type: 'chat.bsky.convo.defs#messageView' }])
  } catch (e) {
    catchError(e)
  }
}

async function deleteForMe(m: MessageView) {
  try {
    await useChatAgent().chat.bsky.convo.deleteMessageForSelf({ convoId, messageId: m.id })
    messages.value = messages.value.filter((x) => x.id !== m.id)
  } catch (e) {
    catchError(e)
  }
}

async function copyText(value: string) {
  await copy(value)
  toast.success(t('common.copied'))
}

function systemText(m: ChatBskyConvoDefs.SystemMessageView): string {
  const d = m.data as { $type: string; member?: { did: string }; newName?: string }
  const member = d.member ? nameOf(d.member.did) : ''
  switch (d.$type) {
    case 'chat.bsky.convo.defs#systemMessageDataAddMember':
      return t('chat.system.added', { name: member })
    case 'chat.bsky.convo.defs#systemMessageDataMemberJoin':
      return t('chat.system.joined', { name: member })
    case 'chat.bsky.convo.defs#systemMessageDataRemoveMember':
      return t('chat.system.removed', { name: member })
    case 'chat.bsky.convo.defs#systemMessageDataMemberLeave':
      return t('chat.system.left', { name: member })
    case 'chat.bsky.convo.defs#systemMessageDataEditGroup':
      return t('chat.system.renamed', { name: d.newName ?? '' })
    case 'chat.bsky.convo.defs#systemMessageDataLockConvo':
    case 'chat.bsky.convo.defs#systemMessageDataLockConvoPermanently':
      return t('chat.system.locked')
    case 'chat.bsky.convo.defs#systemMessageDataUnlockConvo':
      return t('chat.system.unlocked')
    default:
      return t('chat.systemMessage')
  }
}

// 日付の区切りと、連続する同じ送信者のアバター・名前の省略
const dayKey = (iso: string) => new Date(iso).toDateString()
function showDate(i: number) {
  return i === 0 || dayKey(messages.value[i].sentAt) !== dayKey(messages.value[i - 1].sentAt)
}
function senderOf(m: ChatItem | undefined): string | null {
  return m && m.$type !== 'chat.bsky.convo.defs#systemMessageView' ? m.sender.did : null
}
function showSender(i: number) {
  return i === 0 || senderOf(messages.value[i]) !== senderOf(messages.value[i - 1]) || showDate(i)
}
const formatDay = (iso: string) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(iso))
const formatTime = (iso: string) => new Intl.DateTimeFormat(locale.value, { timeStyle: 'short' }).format(new Date(iso))
</script>

<style scoped>
.chat-page {
  display: flex;
  flex-direction: column;
  min-height: calc(100dvh - var(--v-layout-top, 64px) - var(--v-layout-bottom, 0px));
  padding-bottom: 0;
}

.chat-messages {
  flex: 1;
  padding: 8px 12px 16px;
}

.chat-date {
  text-align: center;
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
  margin: 16px 0 8px;
}

.chat-system {
  text-align: center;
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
  margin: 8px 0;
}

.chat-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  margin-top: 6px;
}

.chat-row--mine {
  justify-content: flex-end;
}

.chat-row__avatar--hidden {
  visibility: hidden;
}

.chat-bubble-wrap {
  display: flex;
  flex-direction: column;
  max-width: min(80%, 520px);
  min-width: 0;
}

.chat-row--mine .chat-bubble-wrap {
  align-items: flex-end;
}

.chat-sender {
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
  margin: 0 0 2px 4px;
}

.chat-bubble {
  padding: 8px 12px;
  border-radius: 16px 16px 16px 4px;
  background: var(--color-neutral-solid-gray-50);
  overflow-wrap: anywhere;
}

.chat-bubble--mine {
  border-radius: 16px 16px 4px;
  background: var(--dads-key);
  color: var(--color-neutral-white);
}

/* 自分のメッセージ内のリンクは白地に紺だと読めないため白にする */
.chat-bubble--mine :deep(a) {
  color: var(--color-neutral-white) !important;
}

.chat-embed-guard {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 12px;
  border: 1px dashed var(--dads-border);
  border-radius: 8px;
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
  overflow-wrap: anywhere;
}

.chat-bubble--deleted {
  font-style: italic;
  color: var(--dads-text-sub);
  background: transparent;
  border: 1px dashed var(--dads-border);
}

.chat-reactions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.chat-reaction {
  border: 1px solid var(--dads-border);
  border-radius: 999px;
  background: var(--color-neutral-white);
  padding: 0 8px;
  font: inherit;
  font-size: var(--font-size-14);
  cursor: pointer;
}

.chat-reaction--mine {
  border-color: var(--dads-key);
  background: var(--dads-key-bg);
}

.chat-meta {
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 0.75rem;
  color: var(--dads-text-sub);
  margin-top: 2px;
}

.chat-composer {
  position: sticky;
  bottom: var(--v-layout-bottom, 0);
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 12px;
  background: var(--color-neutral-white);
  border-top: 1px solid var(--dads-divider);
}

.chat-composer__row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.chat-composer__reply {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0 2px 8px;
  border-left: 3px solid var(--dads-key);
  min-width: 0;
}

.chat-composer__reply-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  font-size: var(--font-size-14);
}

.chat-composer__reply-label {
  font-weight: 700;
  overflow-wrap: anywhere;
}

.chat-composer__reply-text {
  overflow: hidden;
  color: var(--dads-text-sub);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.chat-row--highlight .chat-bubble {
  outline: 3px solid var(--dads-focus);
  outline-offset: 2px;
}

.chat-bubble-wrap:focus-visible {
  outline: 2px solid var(--dads-key);
  outline-offset: 2px;
}

.chat-composer__input {
  flex: 1;
  min-width: 0;
}

.chat-composer__counter {
  font-size: var(--font-size-14);
  align-self: center;
}
</style>
