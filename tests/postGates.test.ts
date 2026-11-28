import { describe, expect, it } from 'vitest'
import { interactionFromPrefs, postgateRules, threadgateAllow } from '@/lib/postGates'
import { fromDraft } from '@/lib/drafts'

describe('返信・引用の制限', () => {
  it('既定設定 (postInteractionSettingsPref) を画面の設定に変換する', () => {
    expect(interactionFromPrefs(undefined)).toEqual({ reply: 'everyone', rules: [], disableQuotes: false })
    expect(interactionFromPrefs({ threadgateAllowRules: [] })).toMatchObject({ reply: 'nobody' })
    expect(
      interactionFromPrefs({
        threadgateAllowRules: [{ $type: 'app.bsky.feed.threadgate#followingRule' }, { $type: 'app.bsky.feed.threadgate#mentionRule' }],
        postgateEmbeddingRules: [{ $type: 'app.bsky.feed.postgate#disableRule' }],
      }),
    ).toEqual({ reply: 'custom', rules: ['following', 'mention'], disableQuotes: true })
  })

  it('threadgate の allow を作る (undefined は制限なし、空配列は返信不可)', () => {
    expect(threadgateAllow({ reply: 'everyone', rules: ['mention'], disableQuotes: false })).toBeUndefined()
    expect(threadgateAllow({ reply: 'nobody', rules: [], disableQuotes: false })).toEqual([])
    expect(threadgateAllow({ reply: 'custom', rules: ['follower'], disableQuotes: false })).toEqual([
      { $type: 'app.bsky.feed.threadgate#followerRule' },
    ])
  })

  it('引用不可は postgate#disableRule になる', () => {
    expect(postgateRules({ reply: 'everyone', rules: [], disableQuotes: true })).toEqual([{ $type: 'app.bsky.feed.postgate#disableRule' }])
    expect(postgateRules({ reply: 'everyone', rules: [], disableQuotes: false })).toEqual([])
  })

  it('下書きから本文と設定を復元する', () => {
    const content = fromDraft({
      posts: [{ text: '1 つ目' }, { text: '2 つ目' }],
      langs: ['ja'],
      threadgateAllow: [{ $type: 'app.bsky.feed.threadgate#mentionRule' }],
    })
    expect(content).toEqual({
      text: '1 つ目\n\n2 つ目',
      langs: ['ja'],
      interaction: { reply: 'custom', rules: ['mention'], disableQuotes: false },
    })
  })
})
