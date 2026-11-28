import { describe, expect, it } from 'vitest'
import { composeIntentText, followIntentActor, INTENT_TEXT_MAX_LENGTH } from '@/lib/intent'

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
})
