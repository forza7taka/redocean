import { AtUri } from '@atproto/api'
import type { $Typed, AppBskyActorDefs, AppBskyFeedPostgate, AppBskyFeedThreadgate, AtpAgent } from '@atproto/api'

export type ReplyRule = 'mention' | 'follower' | 'following'

/** 投稿時の返信・引用の設定 */
export interface InteractionSettings {
  /** 'everyone': 誰でも返信可 / 'nobody': 返信不可 / 'custom': rules に該当する人のみ */
  reply: 'everyone' | 'nobody' | 'custom'
  rules: ReplyRule[]
  /** 引用を許可しない (postgate#disableRule) */
  disableQuotes: boolean
}

type ThreadgateRule =
  $Typed<AppBskyFeedThreadgate.MentionRule> | $Typed<AppBskyFeedThreadgate.FollowerRule> | $Typed<AppBskyFeedThreadgate.FollowingRule>

const RULE_TYPES: Record<ReplyRule, ThreadgateRule['$type']> = {
  mention: 'app.bsky.feed.threadgate#mentionRule',
  follower: 'app.bsky.feed.threadgate#followerRule',
  following: 'app.bsky.feed.threadgate#followingRule',
}

export const DEFAULT_INTERACTION: InteractionSettings = { reply: 'everyone', rules: [], disableQuotes: false }

/** Bluesky の「投稿の既定設定」(postInteractionSettingsPref) から初期値を作る */
export function interactionFromPrefs(pref: AppBskyActorDefs.PostInteractionSettingsPref | undefined): InteractionSettings {
  const allow = pref?.threadgateAllowRules
  const rules = (allow ?? []).flatMap((r): ReplyRule[] => {
    const entry = Object.entries(RULE_TYPES).find(([, type]) => type === r.$type)
    return entry ? [entry[0] as ReplyRule] : []
  })
  return {
    reply: allow === undefined ? 'everyone' : rules.length ? 'custom' : 'nobody',
    rules,
    disableQuotes: Boolean(pref?.postgateEmbeddingRules?.some((r) => r.$type === 'app.bsky.feed.postgate#disableRule')),
  }
}

/** threadgate の allow (undefined は制限なし、空配列は返信不可) */
export function threadgateAllow(settings: InteractionSettings): ThreadgateRule[] | undefined {
  if (settings.reply === 'everyone') return undefined
  if (settings.reply === 'nobody') return []
  return settings.rules.map((rule) => ({ $type: RULE_TYPES[rule] }) as ThreadgateRule)
}

export function postgateRules(settings: InteractionSettings): $Typed<AppBskyFeedPostgate.DisableRule>[] {
  return settings.disableQuotes ? [{ $type: 'app.bsky.feed.postgate#disableRule' }] : []
}

/**
 * 投稿後に threadgate / postgate レコードを作成する (レコードキーは投稿と同じ)。
 * threadgate はスレッドの起点の投稿にのみ付けられる。
 */
export async function applyInteractionSettings(
  agent: AtpAgent,
  postUri: string,
  settings: InteractionSettings,
  { isRoot }: { isRoot: boolean },
): Promise<void> {
  const { host: repo, rkey } = new AtUri(postUri)
  const createdAt = new Date().toISOString()
  const allow = threadgateAllow(settings)
  if (isRoot && allow !== undefined) {
    await agent.app.bsky.feed.threadgate.create({ repo, rkey }, { post: postUri, allow, createdAt })
  }
  const embeddingRules = postgateRules(settings)
  if (embeddingRules.length) {
    await agent.app.bsky.feed.postgate.create({ repo, rkey }, { post: postUri, embeddingRules, createdAt })
  }
}
