import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { Agent, BSKY_LABELER_DID, moderatePost } from '@atproto/api'
import type { PostView } from '@/types'
import { postModeration, uiOf } from '@/lib/moderation'
import { useAccountsStore } from '@/stores/accounts'
import { defaultModerationOpts, fallbackModerationOpts, useBskyStore } from '@/stores/bsky'
import type { LoadedPreferences } from '@/stores/bsky'

const author = { did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', handle: 'aoi.example' }
const uri = `at://${author.did}/app.bsky.feed.post/3aaaaaaaaaaaa`
const post = (val?: string) =>
  ({
    uri,
    cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
    author,
    record: { $type: 'app.bsky.feed.post', text: 'テスト', createdAt: '2027-01-01T00:00:00.000Z' },
    indexedAt: '2027-01-01T00:00:00.000Z',
    labels: val ? [{ src: BSKY_LABELER_DID, uri, val, cts: '2027-01-01T00:00:00.000Z' }] : [],
  }) as unknown as PostView

describe('設定 (preferences) を読めていないときの判定 (#292)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each(['porn', 'sexual', 'graphic-media'])('成人向けのラベル (%s) は隠し、表示に切り替えられない', (val) => {
    expect(useBskyStore().prefs).toBeNull()
    const decision = postModeration(post(val))
    expect(uiOf(decision, 'contentList').filter).toBe(true)
    expect(uiOf(decision, 'contentMedia').blur).toBe(true)
    expect(uiOf(decision, 'contentMedia').noOverride).toBe(true)
  })

  it('ラベルのない投稿はそのまま出す', () => {
    const decision = postModeration(post())
    expect(uiOf(decision, 'contentList').filter).toBe(false)
    expect(uiOf(decision, 'contentMedia').blur).toBe(false)
  })

  it('ログイン中なら、「ログアウト中の人に見せない」人の投稿は隠さない', () => {
    useAccountsStore().activeDid = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb'
    const label = {
      src: author.did,
      uri: `at://${author.did}/app.bsky.actor.profile/self`,
      val: '!no-unauthenticated',
      cts: '2027-01-01T00:00:00.000Z',
    }
    const decision = postModeration({ ...post(), author: { ...author, labels: [label] } } as unknown as PostView)
    expect(uiOf(decision, 'contentList').filter).toBe(false)
    expect(uiOf(decision, 'contentView').blur).toBe(false)
  })

  it('自分の投稿は、成人向けのラベルが付いていても一覧から消さない', () => {
    useAccountsStore().activeDid = author.did
    expect(uiOf(postModeration(post('porn')), 'contentList').filter).toBe(false)
  })

  it('初めの値が SDK と同じ', async () => {
    const agent = new Agent(async () => new Response('{"preferences":[]}', { headers: { 'content-type': 'application/json' } }))
    expect(defaultModerationOpts().prefs).toEqual((await agent.getPreferences()).moderationPrefs)
  })

  it('ほかのアカウントの設定を読めないときは、ミュートを残して成人向けを隠す', () => {
    const base = defaultModerationOpts('did:plc:bbbbbbbbbbbbbbbbbbbbbbbb')
    const prefs = { ...base.prefs, adultContentEnabled: true, labels: { porn: 'ignore' as const }, hiddenPosts: [uri] }
    const opts = fallbackModerationOpts({ ...base, prefs }, 'did:plc:cccccccccccccccccccccccc')
    expect(opts.userDid).toBe('did:plc:cccccccccccccccccccccccc')
    expect(opts.prefs.hiddenPosts).toEqual([uri])
    expect(uiOf(moderatePost(post('porn'), { ...opts, prefs: { ...opts.prefs, hiddenPosts: [] } }), 'contentList').filter).toBe(true)
  })

  it('設定を読めたら、その設定で判定する', () => {
    const bsky = useBskyStore()
    const moderationPrefs = { ...bsky.moderationOpts.prefs, adultContentEnabled: true, labels: { porn: 'ignore' } }
    bsky.apply({ prefs: { moderationPrefs }, labelDefs: {}, userDid: author.did } as unknown as LoadedPreferences)
    expect(uiOf(postModeration(post('porn')), 'contentList').filter).toBe(false)
    bsky.reset()
    expect(uiOf(postModeration(post('porn')), 'contentList').filter).toBe(true)
  })
})
