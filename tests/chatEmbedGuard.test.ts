import { describe, expect, it } from 'vitest'
import { embedHasMedia, shouldGuardChatEmbed } from '@/lib/chat'
import type { ChatMember } from '@/lib/chat'

const images = { $type: 'app.bsky.embed.images#view', images: [] }
const video = { $type: 'app.bsky.embed.video#view', cid: 'c', playlist: 'p' }
const linkWithThumb = {
  $type: 'app.bsky.embed.external#view',
  external: { uri: 'https://e.com', title: '', description: '', thumb: 'https://cdn/t.jpg' },
}
const linkNoThumb = { $type: 'app.bsky.embed.external#view', external: { uri: 'https://e.com', title: '', description: '' } }
const record = (embeds: unknown[] = []) => ({
  $type: 'app.bsky.embed.record#view',
  record: { $type: 'app.bsky.embed.record#viewRecord', uri: 'at://x', cid: 'c', author: {}, value: {}, indexedAt: '', embeds },
})

const member = (following?: string): ChatMember => ({ did: 'did:plc:other', handle: 'other.test', viewer: following ? { following } : {} })

describe('embedHasMedia', () => {
  it('画像・動画・サムネイル付きリンクを含む投稿は true', () => {
    expect(embedHasMedia(record([images]))).toBe(true)
    expect(embedHasMedia(record([video]))).toBe(true)
    expect(embedHasMedia(record([linkWithThumb]))).toBe(true)
    expect(embedHasMedia(record([{ $type: 'app.bsky.embed.recordWithMedia#view', record: {}, media: images }]))).toBe(true)
  })
  it('文字だけの投稿・サムネイルなしのリンク・削除済みは false', () => {
    expect(embedHasMedia(record())).toBe(false)
    expect(embedHasMedia(record([linkNoThumb]))).toBe(false)
    expect(embedHasMedia({ $type: 'app.bsky.embed.record#view', record: { $type: 'app.bsky.embed.record#viewNotFound' } })).toBe(false)
    expect(embedHasMedia(undefined)).toBe(false)
  })
  it('引用の中の引用 (1 段) の画像も見る', () => {
    expect(embedHasMedia(record([record([images])]))).toBe(true)
  })
})

describe('shouldGuardChatEmbed', () => {
  const me = 'did:plc:me'
  it('フォローしていない相手の画像入りの埋め込みは隠す', () => {
    expect(shouldGuardChatEmbed('did:plc:other', me, member(), record([images]))).toBe(true)
  })
  it('送り主の情報がないときも隠す', () => {
    expect(shouldGuardChatEmbed('did:plc:other', me, undefined, record([images]))).toBe(true)
  })
  it('フォロー中の相手・自分・画像なしは隠さない', () => {
    expect(shouldGuardChatEmbed('did:plc:other', me, member('at://did:plc:me/app.bsky.graph.follow/1'), record([images]))).toBe(false)
    expect(shouldGuardChatEmbed(me, me, undefined, record([images]))).toBe(false)
    expect(shouldGuardChatEmbed('did:plc:other', me, member(), record())).toBe(false)
  })
})
