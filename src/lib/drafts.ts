import type { Agent, AppBskyDraftDefs } from '@atproto/api'
import { useAgent } from '@/lib/agent'
import { postgateRules, threadgateAllow } from '@/lib/postGates'
import type { InteractionSettings, ReplyRule } from '@/lib/postGates'

export type DraftView = AppBskyDraftDefs.DraftView

export interface DraftContent {
  text: string
  langs: string[]
  interaction: InteractionSettings
}

/**
 * 下書き (app.bsky.draft) はサーバに保存され、他の端末・アプリと共有される。
 * 画像は端末内のファイル参照 (localRef) しか保存できないため、本文と設定のみを保存する。
 */
function toDraft(content: DraftContent): AppBskyDraftDefs.Draft {
  return {
    deviceName: 'redocean',
    posts: [{ text: content.text }],
    langs: content.langs.length ? content.langs : undefined,
    threadgateAllow: threadgateAllow(content.interaction),
    postgateEmbeddingRules: postgateRules(content.interaction),
  }
}

export function fromDraft(draft: AppBskyDraftDefs.Draft): DraftContent {
  const allow = draft.threadgateAllow
  const rules = (allow ?? []).flatMap((r): ReplyRule[] => {
    if (r.$type === 'app.bsky.feed.threadgate#mentionRule') return ['mention']
    if (r.$type === 'app.bsky.feed.threadgate#followerRule') return ['follower']
    if (r.$type === 'app.bsky.feed.threadgate#followingRule') return ['following']
    return []
  })
  return {
    text: draft.posts.map((p) => p.text).join('\n\n'),
    langs: draft.langs ?? [],
    interaction: {
      reply: allow === undefined ? 'everyone' : rules.length ? 'custom' : 'nobody',
      rules,
      disableQuotes: Boolean(draft.postgateEmbeddingRules?.length),
    },
  }
}

export async function listDrafts(): Promise<DraftView[]> {
  const { data } = await useAgent().app.bsky.draft.getDrafts({ limit: 50 })
  return data.drafts
}

/** 新規作成 (id なし) または上書き保存し、下書きの id を返す */
export async function saveDraft(content: DraftContent, id?: string): Promise<string> {
  const agent = useAgent()
  const draft = toDraft(content)
  if (id) {
    await agent.app.bsky.draft.updateDraft({ draft: { id, draft } })
    return id
  }
  const { data } = await agent.app.bsky.draft.createDraft({ draft })
  return data.id
}

/** agent: 下書きのアカウント (省略時は表示中のアカウント) */
export async function deleteDraft(id: string, agent: Agent = useAgent()): Promise<void> {
  await agent.app.bsky.draft.deleteDraft({ id })
}
