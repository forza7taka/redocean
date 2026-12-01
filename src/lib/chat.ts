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
