import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import {
  canManageGroup,
  canRemoveMember,
  canUnlockGroup,
  addMemberBlocker,
  groupErrorKey,
  isGroupLocked,
  MAX_GROUP_NAME_GRAPHEMES,
  MAX_GROUP_NAME_LENGTH,
  MEMBERS_PAGE_LIMIT,
  memberRole,
  mergeMembers,
  remainingMemberSlots,
  sortMembers,
  validateGroupName,
} from '@/lib/chat'
import type { ChatMember, ConvoView } from '@/lib/chat'
import ja from '@/lang/ja'

const ME = 'did:plc:me'
const OTHER = 'did:plc:other'
const member = (did: string, role?: string) =>
  ({
    did,
    handle: `${did.slice(8)}.test`,
    ...(role ? { kind: { $type: 'chat.bsky.actor.defs#groupConvoMember', role } } : {}),
  }) as ChatMember
const group = (members: ChatMember[], kind: Record<string, unknown> = {}) =>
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
      lockStatus: 'unlocked',
      lockStatusModerationOverride: false,
      memberCount: members.length,
      memberLimit: 100,
      ...kind,
    },
  }) as unknown as ConvoView
const direct = { id: 'c1', rev: '1', members: [member(ME), member(OTHER)], muted: false, unreadCount: 0 } as unknown as ConvoView

type Def = { errors?: { name: string }[]; parameters?: { properties: Record<string, { maximum?: number }> } }
const def = (nsid: string) => lexicons.getDef(nsid) as unknown as Def

describe('グループのメンバーと設定の管理 (#205)', () => {
  it('lexicon: 管理の API は作成者以外を InsufficientRole で拒否する', () => {
    for (const nsid of [
      'chat.bsky.group.addMembers',
      'chat.bsky.group.removeMembers',
      'chat.bsky.group.editGroup',
      'chat.bsky.convo.unlockConvo',
    ]) {
      expect(def(nsid).errors?.map((e) => e.name)).toContain('InsufficientRole')
    }
    expect(def('chat.bsky.group.editGroup').errors?.map((e) => e.name)).toContain('ConvoLocked')
    expect(def('chat.bsky.group.addMembers').errors?.map((e) => e.name)).toEqual(
      expect.arrayContaining(['ConvoLocked', 'MemberLimitReached']),
    )
    expect(def('chat.bsky.convo.unlockConvo').errors?.map((e) => e.name)).toContain('ConvoLockedByModeration')
    expect(def('chat.bsky.convo.getConvoMembers').parameters?.properties.limit.maximum).toBe(MEMBERS_PAGE_LIMIT)
  })

  it('lexicon: グループ名は 1 文字以上・50 書記素・500 バイトまで', () => {
    const input = (name: string) => ({ convoId: 'g1', name })
    expect(() => lexicons.assertValidXrpcInput('chat.bsky.group.editGroup', input('a'.repeat(MAX_GROUP_NAME_GRAPHEMES)))).not.toThrow()
    expect(() => lexicons.assertValidXrpcInput('chat.bsky.group.editGroup', input('a'.repeat(MAX_GROUP_NAME_GRAPHEMES + 1)))).toThrow()
    expect(() => lexicons.assertValidXrpcInput('chat.bsky.group.editGroup', input(''))).toThrow()
    expect(MAX_GROUP_NAME_LENGTH).toBe(500)
  })

  it('役割を読む', () => {
    expect(memberRole(member(ME, 'owner'))).toBe('owner')
    expect(memberRole(member(ME, 'standard'))).toBe('standard')
    expect(memberRole(member(ME))).toBeNull()
    expect(memberRole(member(ME, 'admin'))).toBeNull()
    expect(memberRole({ ...member(ME), kind: { $type: 'chat.bsky.actor.defs#pastGroupConvoMember' } } as ChatMember)).toBeNull()
  })

  it('管理できるのは作成者だけ', () => {
    expect(canManageGroup(group([member(ME, 'owner'), member(OTHER)]), ME)).toBe(true)
    expect(canManageGroup(group([member(ME, 'standard'), member(OTHER, 'owner')]), ME)).toBe(false)
    expect(canManageGroup(group([member(ME), member(OTHER)]), ME)).toBe(false)
    expect(canManageGroup(group([member(ME, 'owner')]), null)).toBe(false)
    expect(canManageGroup(direct, ME)).toBe(false)
    // 会話の members に役割がなくても、getConvoMembers の一覧で作成者と分かれば管理できる
    expect(canManageGroup(group([member(ME), member(OTHER)]), ME, [member(ME, 'owner')])).toBe(true)
    // 一覧でほかの人が作成者でも、自分の権限にはならない
    expect(canManageGroup(group([member(ME), member(OTHER)]), ME, [member(OTHER, 'owner')])).toBe(false)
  })

  it('削除できるのは、作成者が自分と作成者以外に対してだけ', () => {
    const c = group([member(ME, 'owner'), member(OTHER, 'standard')])
    expect(canRemoveMember(c, ME, member(OTHER, 'standard'))).toBe(true)
    expect(canRemoveMember(c, ME, member(OTHER))).toBe(true)
    // 自分は「退出」で抜ける
    expect(canRemoveMember(c, ME, member(ME, 'owner'))).toBe(false)
    expect(canRemoveMember(c, ME, member('did:plc:x', 'owner'))).toBe(false)
    // 作成者でない人は誰も削除できない
    const notOwner = group([member(ME, 'standard'), member(OTHER, 'owner')])
    expect(canRemoveMember(notOwner, ME, member('did:plc:x', 'standard'))).toBe(false)
  })

  it('ロックの解除は、作成者によるロック (locked) のときだけ', () => {
    const owner = [member(ME, 'owner')]
    expect(canUnlockGroup(group(owner, { lockStatus: 'locked' }), ME)).toBe(true)
    expect(canUnlockGroup(group(owner, { lockStatus: 'unlocked' }), ME)).toBe(false)
    expect(canUnlockGroup(group(owner, { lockStatus: 'locked-permanently' }), ME)).toBe(false)
    expect(canUnlockGroup(group(owner, { lockStatus: 'locked', lockStatusModerationOverride: true }), ME)).toBe(false)
    expect(canUnlockGroup(group([member(ME, 'standard')], { lockStatus: 'locked' }), ME)).toBe(false)
    expect(isGroupLocked(group(owner, { lockStatus: 'locked' }))).toBe(true)
    expect(isGroupLocked(group(owner))).toBe(false)
    expect(isGroupLocked(direct)).toBe(false)
  })

  it('あと何人追加できるか', () => {
    expect(remainingMemberSlots(group([member(ME)], { memberCount: 3, memberLimit: 100 }))).toBe(97)
    expect(remainingMemberSlots(group([member(ME)], { memberCount: 100, memberLimit: 100 }))).toBe(0)
    expect(remainingMemberSlots(group([member(ME)], { memberCount: 120, memberLimit: 100 }))).toBe(0)
    expect(remainingMemberSlots(group([member(ME)], { memberLimit: undefined }))).toBeNull()
    expect(remainingMemberSlots(direct)).toBeNull()
  })

  it('グループ名の検証: 空・上限ちょうど・上限超え', () => {
    expect(validateGroupName('')).toBe('required')
    expect(validateGroupName('   ')).toBe('required')
    expect(validateGroupName('あ'.repeat(MAX_GROUP_NAME_GRAPHEMES))).toBeNull()
    expect(validateGroupName('あ'.repeat(MAX_GROUP_NAME_GRAPHEMES + 1))).toBe('tooLong')
    // 前後の空白は数えない
    expect(validateGroupName(` ${'a'.repeat(MAX_GROUP_NAME_GRAPHEMES)} `)).toBeNull()
    // 絵文字の結合 (家族) は 1 書記素
    expect(validateGroupName('👨‍👩‍👧‍👦'.repeat(MAX_GROUP_NAME_GRAPHEMES))).toBe('tooLong') // 50 書記素だが 500 バイトを超える
    expect(validateGroupName('👍'.repeat(MAX_GROUP_NAME_GRAPHEMES))).toBeNull()
  })

  it('メンバーのページをつなぎ、作成者を先頭にする', () => {
    const merged = mergeMembers([member(ME), member(OTHER)], [member(OTHER), member('did:plc:x'), member('did:plc:x')])
    expect(merged.map((m) => m.did)).toEqual([ME, OTHER, 'did:plc:x'])
    const sorted = sortMembers([member(ME, 'standard'), member(OTHER, 'owner'), member('did:plc:x')])
    expect(sorted.map((m) => m.did)).toEqual([OTHER, ME, 'did:plc:x'])
  })

  it('エラーを文言に置き換える (文言があること)', () => {
    const keys = ['InsufficientRole', 'ConvoLocked', 'MemberLimitReached', 'ConvoLockedByModeration'].map((error) =>
      groupErrorKey({ error }),
    )
    for (const key of keys) {
      expect(key).toBeTruthy()
      const value = key!.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], ja)
      expect(typeof value).toBe('string')
    }
    expect(groupErrorKey({ error: 'Other' })).toBeNull()
    expect(groupErrorKey('x')).toBeNull()
  })

  it('メンバーの追加の失敗は、lexicon のエラーすべてを文言にする (1 人なら名前入り)', () => {
    // InvalidConvo (会話がない) はサーバのメッセージのまま出す
    const errors = (def('chat.bsky.group.addMembers').errors ?? []).map((e) => e.name).filter((name) => name !== 'InvalidConvo')
    expect(errors.length).toBe(9)
    const lookup = (key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], ja)
    for (const error of errors) {
      for (const single of [false, true]) {
        const key = groupErrorKey({ error }, single)
        expect(key, `${error} (${single})`).toBeTruthy()
        expect(typeof lookup(key!), key!).toBe('string')
      }
    }
    expect(groupErrorKey({ error: 'UserForbidsGroups' }, true)).toBe('chat.group.error.forbidsGroupsOne')
    expect(groupErrorKey({ error: 'UserForbidsGroups' })).toBe('chat.group.error.forbidsGroups')
    expect(groupErrorKey({ error: 'BlockedSubject' }, true)).toBe('chat.group.error.blockedOne')
    expect(lookup('chat.group.error.notFollowedOne')).toContain('{name}')
    // 相手によらないエラーは、1 人でも同じ文言
    expect(groupErrorKey({ error: 'ConvoLocked' }, true)).toBe('chat.group.lockedNotice')
  })

  it('追加の候補にできない人', () => {
    expect(addMemberBlocker({ did: 'x', viewer: { blocking: 'at://x' } })).toBe('blocked')
    expect(addMemberBlocker({ did: 'x', viewer: { blockedBy: true } })).toBe('blocked')
    expect(addMemberBlocker({ did: 'x', viewer: { blockingByList: { uri: 'at://l' } } })).toBe('blocked')
    expect(addMemberBlocker({ did: 'x', chatDisabled: true })).toBe('chatDisabled')
    expect(addMemberBlocker({ did: 'x', associated: { chat: { allowIncoming: 'none' } } })).toBe('noIncoming')
    expect(addMemberBlocker({ did: 'x', associated: { chat: { allowIncoming: 'following' } }, viewer: {} })).toBeNull()
    expect(addMemberBlocker(null)).toBeNull()
  })
})
