import type { AtpAgent, ChatBskyActorDefs, ChatBskyConvoDefs } from '@atproto/api'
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

const proxied = new WeakMap<AtpAgent, AtpAgent>()

/** チャットサービスへプロキシする Agent (アカウントごとに 1 つ) */
export function useChatAgent(): AtpAgent {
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
