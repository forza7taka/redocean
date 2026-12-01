import { RichText } from '@atproto/api'
import type { Agent, ChatBskyActorDefs, ChatBskyConvoDefs } from '@atproto/api'
import { useAgent } from '@/lib/agent'
import { asError } from '@/types'

/** Bluesky のチャットサービス (DM はこのサービスへ PDS 経由でプロキシして呼び出す) */
export const CHAT_SERVICE_DID = 'did:web:api.bsky.chat'

/** メッセージ本文の上限 (chat.bsky.convo.defs#messageInput: maxGraphemes 1000) */
export const MAX_MESSAGE_GRAPHEMES = 1000
/** グループ名の上限 (chat.bsky.group.createGroup: maxGraphemes 50) */
export const MAX_GROUP_NAME_GRAPHEMES = 50
/** リアクションの候補 (chat.bsky.convo.addReaction の value は 1 書記素) */
export const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🙏']

export type ConvoView = ChatBskyConvoDefs.ConvoView
export type ChatMember = ChatBskyActorDefs.ProfileViewBasic
export type MessageView = ChatBskyConvoDefs.MessageView
export type ChatItem =
  | (ChatBskyConvoDefs.MessageView & { $type: 'chat.bsky.convo.defs#messageView' })
  | (ChatBskyConvoDefs.DeletedMessageView & { $type: 'chat.bsky.convo.defs#deletedMessageView' })
  | (ChatBskyConvoDefs.SystemMessageView & { $type: 'chat.bsky.convo.defs#systemMessageView' })

const proxied = new WeakMap<Agent, Agent>()

/** チャットサービスへプロキシする Agent (アカウントごとに 1 つ) */
export function useChatAgent(): Agent {
  const agent = useAgent()
  let chat = proxied.get(agent)
  if (!chat) {
    chat = agent.withProxy('bsky_chat', CHAT_SERVICE_DID)
    proxied.set(agent, chat)
  }
  return chat
}

/**
 * DM の権限がないアプリパスワードでログインしている場合のエラーか。
 * (アプリパスワード作成時に「ダイレクトメッセージへのアクセスを許可」が必要)
 */
export function isChatPermissionError(e: unknown): boolean {
  const err = asError(e)
  const message = (err.message ?? '').toLowerCase()
  return err.error === 'InvalidToken' || message.includes('scope') || message.includes('app password')
}

export function isGroup(convo: ConvoView): boolean {
  return convo.kind?.$type === 'chat.bsky.convo.defs#groupConvo'
}

export function groupInfo(convo: ConvoView): ChatBskyConvoDefs.GroupConvo | null {
  return isGroup(convo) ? (convo.kind as ChatBskyConvoDefs.GroupConvo) : null
}

/** 自分がグループの作成者 (owner) か */
export function isGroupOwner(convo: ConvoView, myDid: string | null): boolean {
  if (!groupInfo(convo) || !myDid) return false
  const me = convo.members.find((m) => m.did === myDid)
  const kind = me?.kind as { $type?: string; role?: string } | undefined
  return kind?.$type === 'chat.bsky.actor.defs#groupConvoMember' && kind.role === 'owner'
}

/**
 * 抜ける前にグループをロックする必要があるか (#156)。
 * chat.bsky.convo.leaveConvo の仕様で、作成者はロックしてからでないと抜けられない (OwnerCannotLeave)。
 */
export function mustLockBeforeLeave(convo: ConvoView, myDid: string | null): boolean {
  const group = groupInfo(convo)
  return Boolean(group && group.lockStatus === 'unlocked' && isGroupOwner(convo, myDid))
}

/** 会話の相手 (自分以外のメンバー) */
export function otherMembers(convo: ConvoView, myDid: string | null): ChatMember[] {
  return convo.members.filter((m) => m.did !== myDid)
}

/** 会話の表示名: グループ名、または相手の表示名 */
export function convoTitle(convo: ConvoView, myDid: string | null): string {
  const group = groupInfo(convo)
  if (group) return group.name
  const others = otherMembers(convo, myDid)
  return others.map((m) => m.displayName || m.handle).join('、') || convo.members[0]?.handle || ''
}

/** 一覧に出す最後のメッセージの要約 */
export function lastMessagePreview(convo: ConvoView): { text: string; senderDid?: string; deleted?: boolean; system?: boolean } | null {
  const last = convo.lastMessage
  if (!last) return null
  if (last.$type === 'chat.bsky.convo.defs#messageView') {
    const m = last as MessageView
    return { text: m.text, senderDid: m.sender.did }
  }
  if (last.$type === 'chat.bsky.convo.defs#deletedMessageView') {
    return { text: '', senderDid: (last as ChatBskyConvoDefs.DeletedMessageView).sender.did, deleted: true }
  }
  return { text: '', system: true }
}

export function lastMessageAt(convo: ConvoView): string | undefined {
  const last = convo.lastMessage as { sentAt?: string } | undefined
  return last?.sentAt
}

/** 埋め込みの中に画像・動画・リンクカードのサムネイルがあるか (ネストした引用は 1 段まで見る) */
export function embedHasMedia(embed: unknown, depth = 0): boolean {
  if (!embed || typeof embed !== 'object') return false
  const e = embed as { $type?: unknown; record?: unknown; media?: unknown; external?: { thumb?: unknown } }
  switch (e.$type) {
    case 'app.bsky.embed.images#view':
    case 'app.bsky.embed.video#view':
    case 'app.bsky.embed.gallery#view':
      return true
    case 'app.bsky.embed.external#view':
      return typeof e.external?.thumb === 'string' && e.external.thumb !== ''
    case 'app.bsky.embed.recordWithMedia#view':
      return true
    case 'app.bsky.embed.record#view': {
      if (depth > 1) return false
      const r = e.record as { $type?: unknown; embeds?: unknown[] } | undefined
      if (!r || r.$type !== 'app.bsky.embed.record#viewRecord') return false
      return (r.embeds ?? []).some((x) => embedHasMedia(x, depth + 1))
    }
    default:
      return false
  }
}

/**
 * DM の埋め込み (投稿) を隠すか。フォローしていない相手が送った、画像・動画を含む埋め込みを隠す (TODO #97)。
 * 自分が送ったもの・フォロー中の相手のものは隠さない。送り主の情報がないときは安全側に倒して隠す。
 */
export function shouldGuardChatEmbed(senderDid: string, myDid: string | null, sender: ChatMember | undefined, embed: unknown): boolean {
  if (senderDid === myDid) return false
  if (!embedHasMedia(embed)) return false
  return !sender?.viewer?.following
}

// ---- 返信 (#178) ----

/** 吹き出しに出す返信先の要約。messageView.replyTo (union) を検証して読む */
export type ReplyPreview =
  | { kind: 'message'; id: string; senderDid: string; text: string; hasEmbed: boolean }
  | { kind: 'deleted'; id: string | null; senderDid: string | null }
  | { kind: 'beforeJoin' }

/** 返信先の引用に出す本文の長さ (文字数。長いものは CSS でも 2 行に切る) */
export const REPLY_EXCERPT_LENGTH = 120

const nonEmpty = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/**
 * messageView.replyTo を表示用に読む (#178)。他人が送ったデータなので型を確かめる。
 * 未知の種類・形の崩れたものは null (返信先を出さない)。
 */
export function replyPreview(replyTo: unknown): ReplyPreview | null {
  if (!replyTo || typeof replyTo !== 'object') return null
  const r = replyTo as { $type?: unknown; id?: unknown; text?: unknown; sender?: { did?: unknown } | null; embed?: unknown }
  switch (r.$type) {
    case 'chat.bsky.convo.defs#messageView': {
      const id = nonEmpty(r.id)
      const senderDid = nonEmpty(r.sender?.did)
      if (!id || !senderDid) return null
      const text = typeof r.text === 'string' ? r.text : ''
      return { kind: 'message', id, senderDid, text: excerpt(text), hasEmbed: Boolean(r.embed) }
    }
    case 'chat.bsky.convo.defs#deletedMessageView':
      return { kind: 'deleted', id: nonEmpty(r.id), senderDid: nonEmpty(r.sender?.did) }
    case 'chat.bsky.convo.defs#messageBeforeUserJoinedGroupView':
      return { kind: 'beforeJoin' }
    default:
      return null
  }
}

/** 引用に出す本文を短くする (改行は空白にまとめ、長いものは … で切る。サロゲートペアを分けない) */
export function excerpt(text: string, max = REPLY_EXCERPT_LENGTH): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const chars = Array.from(flat)
  return chars.length > max ? chars.slice(0, max).join('') + '…' : flat
}

/** chat.bsky.convo.sendMessage の message (chat.bsky.convo.defs#messageInput)。返信のときは replyTo を付ける */
export function buildMessageInput(
  text: string,
  facets: ChatBskyConvoDefs.MessageInput['facets'],
  replyToId?: string | null,
): ChatBskyConvoDefs.MessageInput {
  const input: ChatBskyConvoDefs.MessageInput = { text }
  if (facets?.length) input.facets = facets
  if (replyToId) input.replyTo = { messageId: replyToId }
  return input
}

/** 返信先に選べるメッセージか (通常のメッセージだけ。削除済み・システムメッセージは不可) */
export function canReplyTo(item: { $type?: string; id?: string } | null | undefined): boolean {
  return Boolean(item && item.$type === 'chat.bsky.convo.defs#messageView' && item.id)
}

// ---- グループの管理 (#205) ----

/** chat.bsky.convo.getConvoMembers の limit の上限 */
export const MEMBERS_PAGE_LIMIT = 100
/** グループ名の maxLength (chat.bsky.group.editGroup。lexicon の maxLength は UTF-8 のバイト数) */
export const MAX_GROUP_NAME_LENGTH = 500

export type MemberRole = 'owner' | 'standard' | null

/** メンバーの役割 (chat.bsky.actor.defs#groupConvoMember の role)。分からなければ null */
export function memberRole(member: ChatMember): MemberRole {
  const kind = member.kind as { $type?: string; role?: string } | undefined
  if (kind?.$type !== 'chat.bsky.actor.defs#groupConvoMember') return null
  return kind.role === 'owner' || kind.role === 'standard' ? kind.role : null
}

/**
 * グループを管理できるか (メンバーの追加・削除・名前の編集・ロックの解除)。
 * lexicon の InsufficientRole の通り作成者 (owner) だけ。getConvoMembers で取った一覧に自分の役割があればそれも見る。
 */
export function canManageGroup(convo: ConvoView, myDid: string | null, fetched: ChatMember[] = []): boolean {
  if (!groupInfo(convo) || !myDid) return false
  if (isGroupOwner(convo, myDid)) return true
  const me = fetched.find((m) => m.did === myDid)
  return Boolean(me && memberRole(me) === 'owner')
}

/** メンバーを削除できるか: 作成者が、自分と作成者以外のメンバーに対して (自分は「会話から退出」で抜ける) */
export function canRemoveMember(convo: ConvoView, myDid: string | null, member: ChatMember, fetched: ChatMember[] = []): boolean {
  if (!canManageGroup(convo, myDid, fetched)) return false
  return member.did !== myDid && memberRole(member) !== 'owner'
}

/** ロック中か (名前の編集・メンバーの追加は ConvoLocked で拒否される) */
export function isGroupLocked(convo: ConvoView): boolean {
  const group = groupInfo(convo)
  return Boolean(group && group.lockStatus !== 'unlocked')
}

/**
 * ロックを解除できるか: 作成者で、作成者によるロック (locked) のとき。
 * locked-permanently と、モデレーションによるロック (lockStatusModerationOverride) は解除できない。
 */
export function canUnlockGroup(convo: ConvoView, myDid: string | null, fetched: ChatMember[] = []): boolean {
  const group = groupInfo(convo)
  if (!group || !canManageGroup(convo, myDid, fetched)) return false
  return group.lockStatus === 'locked' && !group.lockStatusModerationOverride
}

/** あと何人追加できるか (groupConvo の memberLimit - memberCount)。分からなければ null (画面では制限しない) */
export function remainingMemberSlots(convo: ConvoView): number | null {
  const group = groupInfo(convo)
  if (!group || !Number.isFinite(group.memberLimit) || !Number.isFinite(group.memberCount)) return null
  return Math.max(0, group.memberLimit - group.memberCount)
}

/** グループ名の検証 (chat.bsky.group.editGroup: minLength 1・maxGraphemes 50・maxLength 500)。前後の空白は除いて送る */
export function validateGroupName(name: string): 'required' | 'tooLong' | null {
  const trimmed = name.trim()
  if (!trimmed) return 'required'
  if (new RichText({ text: trimmed }).graphemeLength > MAX_GROUP_NAME_GRAPHEMES) return 'tooLong'
  if (new TextEncoder().encode(trimmed).length > MAX_GROUP_NAME_LENGTH) return 'tooLong'
  return null
}

/** getConvoMembers のページを、重複を除いてつなぐ */
export function mergeMembers(current: ChatMember[], incoming: ChatMember[]): ChatMember[] {
  const seen = new Set(current.map((m) => m.did))
  const added: ChatMember[] = []
  for (const m of incoming) {
    if (seen.has(m.did)) continue
    seen.add(m.did)
    added.push(m)
  }
  return [...current, ...added]
}

/** chat.bsky.group.addMembers の、相手ごとの理由のエラー -> 文言のキー (chat.group.error.*) */
const ADD_MEMBER_ERRORS: Record<string, string> = {
  NotFollowedBySender: 'notFollowed',
  UserForbidsGroups: 'forbidsGroups',
  BlockedActor: 'blocked',
  BlockedSubject: 'blocked',
  RecipientNotFound: 'notFound',
  AccountSuspended: 'suspended',
}

/**
 * グループの管理の API のエラーを、画面の文言のキーにする (知らないエラーは null: サーバのメッセージを出す)。
 * single: 追加で 1 人だけ選んだとき。相手ごとの理由は、その人の名前 ({name}) を入れた文言にする
 */
export function groupErrorKey(e: unknown, single = false): string | null {
  const error = asError(e).error
  switch (error) {
    case 'InsufficientRole':
      return 'chat.group.notOwner'
    case 'ConvoLocked':
      return 'chat.group.lockedNotice'
    case 'MemberLimitReached':
      return 'chat.group.full'
    case 'ConvoLockedByModeration':
      return 'chat.group.moderationLocked'
  }
  const reason = error ? ADD_MEMBER_ERRORS[error] : undefined
  return reason ? `chat.group.error.${reason}${single ? 'One' : ''}` : null
}

/** 追加の候補にできない理由 (検索結果に出す)。blocked・chatDisabled は選べない。noIncoming は印だけ (グループの招待は別の設定のため) */
export type AddMemberBlocker = 'blocked' | 'chatDisabled' | 'noIncoming' | null

export function addMemberBlocker(profile: unknown): AddMemberBlocker {
  if (!profile || typeof profile !== 'object') return null
  const p = profile as {
    chatDisabled?: unknown
    viewer?: { blocking?: unknown; blockedBy?: unknown; blockingByList?: unknown }
    associated?: { chat?: { allowIncoming?: unknown } }
  }
  if (p.viewer?.blocking || p.viewer?.blockedBy || p.viewer?.blockingByList) return 'blocked'
  if (p.chatDisabled === true) return 'chatDisabled'
  if (p.associated?.chat?.allowIncoming === 'none') return 'noIncoming'
  return null
}

/** 作成者を先頭にする (ほかは API の順のまま) */
export function sortMembers(members: ChatMember[]): ChatMember[] {
  return [...members.filter((m) => memberRole(m) === 'owner'), ...members.filter((m) => memberRole(m) !== 'owner')]
}
