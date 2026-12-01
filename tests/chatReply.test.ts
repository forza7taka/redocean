import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import { buildMessageInput, canReplyTo, excerpt, MAX_MESSAGE_GRAPHEMES, REPLY_EXCERPT_LENGTH, replyPreview } from '@/lib/chat'

const ALICE = 'did:plc:alice'

describe('DM の返信 (#178)', () => {
  it('lexicon: messageInput に replyTo (replyRef: messageId) があり、送信は ReplyTargetNotFound で失敗しうる', () => {
    const input = lexicons.getDef('chat.bsky.convo.defs#messageInput') as unknown as { properties: Record<string, { ref?: string }> }
    expect(input.properties.replyTo.ref).toBe('lex:chat.bsky.convo.defs#replyRef')
    const ref = lexicons.getDef('chat.bsky.convo.defs#replyRef') as unknown as { required: string[] }
    expect(ref.required).toEqual(['messageId'])
    const send = lexicons.getDef('chat.bsky.convo.sendMessage') as unknown as { errors: { name: string }[] }
    expect(send.errors.map((e) => e.name)).toContain('ReplyTargetNotFound')
    const view = lexicons.getDef('chat.bsky.convo.defs#messageView') as unknown as { properties: { replyTo: { refs: string[] } } }
    expect(view.properties.replyTo.refs).toEqual([
      'lex:chat.bsky.convo.defs#messageView',
      'lex:chat.bsky.convo.defs#deletedMessageView',
      'lex:chat.bsky.convo.defs#messageBeforeUserJoinedGroupView',
    ])
  })

  it('返信のときだけ replyTo を付け、lexicon の検証を通る', () => {
    const plain = buildMessageInput('hi', [])
    expect(plain).toEqual({ text: 'hi' })
    const reply = buildMessageInput('hi', undefined, 'm1')
    expect(reply).toEqual({ text: 'hi', replyTo: { messageId: 'm1' } })
    expect(() => lexicons.assertValidXrpcInput('chat.bsky.convo.sendMessage', { convoId: 'c1', message: reply })).not.toThrow()
    // 空の ID は付けない
    expect(buildMessageInput('hi', undefined, '')).toEqual({ text: 'hi' })
    // 上限ちょうどの本文も通る
    const max = buildMessageInput('あ'.repeat(MAX_MESSAGE_GRAPHEMES), undefined, 'm1')
    expect(() => lexicons.assertValidXrpcInput('chat.bsky.convo.sendMessage', { convoId: 'c1', message: max })).not.toThrow()
  })

  it('返信先: 通常のメッセージ', () => {
    const p = replyPreview({
      $type: 'chat.bsky.convo.defs#messageView',
      id: 'm1',
      rev: '1',
      text: 'こんにちは\n元気？',
      sender: { did: ALICE },
      sentAt: '',
    })
    expect(p).toEqual({ kind: 'message', id: 'm1', senderDid: ALICE, text: 'こんにちは 元気？', hasEmbed: false })
  })

  it('返信先: 本文が空で埋め込みだけ', () => {
    const p = replyPreview({ $type: 'chat.bsky.convo.defs#messageView', id: 'm1', text: '', sender: { did: ALICE }, embed: { $type: 'x' } })
    expect(p).toMatchObject({ kind: 'message', text: '', hasEmbed: true })
  })

  it('返信先: 削除されたメッセージ・参加前のメッセージ', () => {
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#deletedMessageView', id: 'm1', sender: { did: ALICE } })).toEqual({
      kind: 'deleted',
      id: 'm1',
      senderDid: ALICE,
    })
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#deletedMessageView' })).toEqual({ kind: 'deleted', id: null, senderDid: null })
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#messageBeforeUserJoinedGroupView' })).toEqual({ kind: 'beforeJoin' })
  })

  it('返信先: 形の崩れたもの・未知の種類は出さない', () => {
    expect(replyPreview(undefined)).toBeNull()
    expect(replyPreview('m1')).toBeNull()
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#messageView', id: 'm1', text: 'x' })).toBeNull()
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#messageView', id: 1, text: 'x', sender: { did: ALICE } })).toBeNull()
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#messageView', id: 'm1', text: 'x', sender: null })).toBeNull()
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#somethingNew', id: 'm1' })).toBeNull()
    // 本文が文字列でなければ空にする
    expect(replyPreview({ $type: 'chat.bsky.convo.defs#messageView', id: 'm1', text: { a: 1 }, sender: { did: ALICE } })).toMatchObject({
      text: '',
    })
  })

  it('引用の本文は長ければ切る (絵文字を分けない)', () => {
    expect(excerpt('a'.repeat(REPLY_EXCERPT_LENGTH))).toBe('a'.repeat(REPLY_EXCERPT_LENGTH))
    expect(excerpt('a'.repeat(REPLY_EXCERPT_LENGTH + 1))).toBe('a'.repeat(REPLY_EXCERPT_LENGTH) + '…')
    const emoji = excerpt('😀'.repeat(5), 3)
    expect(emoji).toBe('😀😀😀…')
    expect(excerpt('  a \n\n b  ')).toBe('a b')
  })

  it('返信先に選べるのは通常のメッセージだけ', () => {
    expect(canReplyTo({ $type: 'chat.bsky.convo.defs#messageView', id: 'm1' })).toBe(true)
    expect(canReplyTo({ $type: 'chat.bsky.convo.defs#deletedMessageView', id: 'm1' })).toBe(false)
    expect(canReplyTo({ $type: 'chat.bsky.convo.defs#systemMessageView', id: 's1' })).toBe(false)
    expect(canReplyTo({ $type: 'chat.bsky.convo.defs#messageView', id: '' })).toBe(false)
    expect(canReplyTo(null)).toBe(false)
  })
})
