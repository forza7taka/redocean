import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import { isGroupOwner, mustLockBeforeLeave } from '@/lib/chat'
import type { ConvoView } from '@/lib/chat'

const ME = 'did:plc:me'
const member = (did: string, role?: string) => ({
  did,
  handle: `${did.slice(8)}.test`,
  ...(role ? { kind: { $type: 'chat.bsky.actor.defs#groupConvoMember', role } } : {}),
})
const group = (lockStatus: string, members: ReturnType<typeof member>[]) =>
  ({
    id: 'g1',
    rev: '1',
    members,
    muted: false,
    unreadCount: 0,
    kind: {
      $type: 'chat.bsky.convo.defs#groupConvo',
      name: 'g',
      createdAt: '2026-11-29T00:00:00.000Z',
      lockStatus,
      lockStatusModerationOverride: false,
      memberCount: members.length,
      memberLimit: 100,
    },
  }) as unknown as ConvoView

describe('グループの作成者が抜けるとき (#156)', () => {
  it('lexicon: 作成者はロックしてからでないと抜けられない (OwnerCannotLeave)', () => {
    const def = lexicons.getDef('chat.bsky.convo.leaveConvo') as unknown as { errors: { name: string }[] }
    expect(def.errors.map((e) => e.name)).toContain('OwnerCannotLeave')
    expect(lexicons.getDef('chat.bsky.convo.lockConvo')).toBeTruthy()
  })

  it('作成者で、ロックされていなければ、先にロックする', () => {
    expect(isGroupOwner(group('unlocked', [member(ME, 'owner')]), ME)).toBe(true)
    expect(mustLockBeforeLeave(group('unlocked', [member(ME, 'owner')]), ME)).toBe(true)
    // ほかのメンバーが残っていても同じ (確認の文言で、ロックされることを知らせる)
    expect(mustLockBeforeLeave(group('unlocked', [member(ME, 'owner'), member('did:plc:alice', 'standard')]), ME)).toBe(true)
  })

  it('すでにロック済み・作成者でない・役割が分からないときはロックしない', () => {
    expect(mustLockBeforeLeave(group('locked', [member(ME, 'owner')]), ME)).toBe(false)
    expect(mustLockBeforeLeave(group('unlocked', [member(ME, 'standard')]), ME)).toBe(false)
    expect(mustLockBeforeLeave(group('unlocked', [member(ME)]), ME)).toBe(false)
    expect(mustLockBeforeLeave(group('unlocked', [member(ME, 'owner')]), null)).toBe(false)
  })

  it('1 対 1 の会話はロックしない', () => {
    const direct = {
      id: 'c1',
      rev: '1',
      members: [member(ME)],
      muted: false,
      unreadCount: 0,
      kind: { $type: 'chat.bsky.convo.defs#directConvo' },
    }
    expect(mustLockBeforeLeave(direct as unknown as ConvoView, ME)).toBe(false)
  })
})
