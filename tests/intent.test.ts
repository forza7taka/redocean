import { describe, expect, it } from 'vitest'
import { composeIntentQuoteUri, composeIntentText, followIntentActor, INTENT_TEXT_MAX_LENGTH, intentQuoteProblem } from '@/lib/intent'
import type { PostView } from '@/types'

describe('intent', () => {
  it('フォローする相手のハンドル / DID を取り出す', () => {
    expect(followIntentActor({ handle: '@Alice.bsky.social' })).toBe('alice.bsky.social')
    expect(followIntentActor({ handle: 'did:plc:abc123' })).toBe('did:plc:abc123')
    expect(followIntentActor({ handle: ['bob.test', 'x.test'] })).toBe('bob.test')
  })

  it('正しくないハンドルは受け付けない', () => {
    expect(followIntentActor({})).toBe(null)
    expect(followIntentActor({ handle: '' })).toBe(null)
    expect(followIntentActor({ handle: 'javascript:alert(1)' })).toBe(null)
    expect(followIntentActor({ handle: '../settings' })).toBe(null)
    expect(followIntentActor({ handle: 'no-dot' })).toBe(null)
    expect(followIntentActor({ handle: 'a'.repeat(3000) + '.test' })).toBe(null)
  })

  it('投稿画面に入れる本文から制御文字を除き、長さを制限する', () => {
    expect(composeIntentText({ text: 'hello\r\nworld\u0000\t!' })).toBe('hello\nworld\t!')
    expect(composeIntentText({})).toBe('')
    expect(Array.from(composeIntentText({ text: '😀'.repeat(5000) }))).toHaveLength(INTENT_TEXT_MAX_LENGTH)
  })

  it('引用する投稿の at-uri を取り出す (#243)', () => {
    const uri = 'at://did:plc:abc123/app.bsky.feed.post/3kabc'
    expect(composeIntentQuoteUri({ 'at-uri': uri })).toBe(uri)
    expect(composeIntentQuoteUri({ 'at-uri': [uri, 'x'] })).toBe(uri)
    expect(composeIntentQuoteUri({ 'at-uri': ' ' + uri + ' ' })).toBe(uri)
  })

  it('投稿の at-uri でなければ無視する (#243)', () => {
    expect(composeIntentQuoteUri({})).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': '' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123/app.bsky.feed.like/3kabc' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123/app.bsky.feed.post' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://alice.bsky.social/app.bsky.feed.post/3kabc' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'https://bsky.app/profile/alice.bsky.social/post/3kabc' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'javascript:alert(1)' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123/app.bsky.feed.post/3kabc?x=1#y' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123/app.bsky.feed.post/..' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123/app.bsky.feed.post/a/b' })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123/app.bsky.feed.post/' + 'a'.repeat(2000) })).toBe(null)
    expect(composeIntentQuoteUri({ 'at-uri': 'at://did:plc:abc123/app.bsky.feed.post/../../x' })).toBe(null)
  })

  it('引用できない理由を返す (#243)', () => {
    const post = (p: { blocking?: string; blockedBy?: boolean; embeddingDisabled?: boolean }) =>
      ({
        author: { did: 'did:plc:a', handle: 'a.test', viewer: { blocking: p.blocking, blockedBy: p.blockedBy } },
        viewer: { embeddingDisabled: p.embeddingDisabled },
      }) as unknown as PostView
    expect(intentQuoteProblem(null)).toBe('notFound')
    expect(intentQuoteProblem(undefined)).toBe('notFound')
    expect(intentQuoteProblem(post({}))).toBe(null)
    expect(intentQuoteProblem(post({ embeddingDisabled: true }))).toBe('quoteDisabled')
    expect(intentQuoteProblem(post({ blocking: 'at://x' }))).toBe('blocked')
    expect(intentQuoteProblem(post({ blockedBy: true }))).toBe('blocked')
  })
})
