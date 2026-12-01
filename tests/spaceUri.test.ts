import { describe, expect, it } from 'vitest'
import { isCanonicalListUri, optOutRkeyOf } from '@/lib/listOptOut'
import { blockRkeyOf } from '@/lib/mutes'
import { isOwnRecord } from '@/lib/otherAccountActions'
import { planLinkSave } from '@/lib/profileLinks'
import { ownDeleteWrites } from '@/lib/starterPack'
import { bskyAppUrl, parsePublicAtUri } from '@/lib/uri'

// スペース (権限付きのデータ) の URI。@atproto/syntax 0.8.0 から AtUri が受け付け、host はスペースの DID になる
const ME = 'did:plc:me'
const OTHER = 'did:plc:other'
const space = (collection: string, rkey: string) => `at:space/${ME}/com.example.space/skey1/${OTHER}/${collection}/${rkey}`

describe('スペースの URI を公開のレコードとして扱わない', () => {
  it('parsePublicAtUri は at:space と形の崩れた URI で null', () => {
    expect(parsePublicAtUri(space('app.bsky.feed.like', '3kabc'))).toBeNull()
    expect(parsePublicAtUri('not a uri')).toBeNull()
    expect(parsePublicAtUri(undefined)).toBeNull()
    expect(parsePublicAtUri(`at://${ME}/app.bsky.feed.like/3kabc`)?.rkey).toBe('3kabc')
  })

  it('自分のレコードとは判定しない', () => {
    expect(isOwnRecord(space('app.bsky.feed.like', '3kabc'), ME)).toBe(false)
    expect(isOwnRecord(`at://${ME}/app.bsky.feed.like/3kabc`, ME)).toBe(true)
    expect(blockRkeyOf(space('app.bsky.graph.block', '3kabc'), ME)).toBeNull()
    expect(optOutRkeyOf(space('app.bsky.graph.referencelistoptout', '3kabc'), ME)).toBeNull()
  })

  it('リストの URI としても、bsky.app のリンクとしても使わない', () => {
    expect(isCanonicalListUri(space('app.bsky.graph.list', '3kabc'))).toBe(false)
    expect(bskyAppUrl(space('app.bsky.feed.post', '3kabc'))).toBe('https://bsky.app/')
  })

  it('プロフィールのリンクの保存で、スペースの URI のレコードを書き換え・削除しない', () => {
    const uri = space('app.bsky.actor.link', '3kabc')
    const plan = planLinkSave([], [uri], '2026-12-01T00:00:00.000Z', ME)
    expect(plan.deletes).toEqual([])
  })

  it('リスト・スターターパックの削除は、自分のリポジトリの決まったコレクションだけを消す', () => {
    const writes = ownDeleteWrites(ME, [
      `at://${ME}/app.bsky.graph.list/3klist`,
      `at://${ME}/app.bsky.graph.listitem/3kitem`,
      `at://${OTHER}/app.bsky.graph.listitem/3kother`,
      `at://${ME}/app.bsky.feed.post/3kpost`,
      space('app.bsky.graph.listitem', '3kspace'),
    ])
    expect(writes.map((w) => w.rkey)).toEqual(['3klist', '3kitem'])
  })
})
