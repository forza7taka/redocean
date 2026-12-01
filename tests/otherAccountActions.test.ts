import { describe, expect, it, vi } from 'vitest'
import type { Agent } from '@atproto/api'
import { adjustCount, createActionGuard, createRecentStates, isOwnRecord, loadPostState, toggleAs } from '@/lib/otherAccountActions'

const B = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb'
const OTHER = 'did:plc:oooooooooooooooooooooooo'
const POST = { uri: `at://${OTHER}/app.bsky.feed.post/3kpost222222`, cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm' }

function fakeAgent(posts: unknown[] = []) {
  return {
    assertDid: B,
    getPosts: vi.fn(async () => ({ data: { posts } })),
    like: vi.fn(async () => ({ uri: `at://${B}/app.bsky.feed.like/3klike222222`, cid: 'x' })),
    repost: vi.fn(async () => ({ uri: `at://${B}/app.bsky.feed.repost/3krepost2222`, cid: 'x' })),
    deleteLike: vi.fn(async () => undefined),
    deleteRepost: vi.fn(async () => undefined),
  }
}
const asAgent = (a: ReturnType<typeof fakeAgent>) => a as unknown as Agent

describe('別のアカウントから見た投稿の状態', () => {
  it('そのアカウントの viewer (いいね・リポスト済み) を読む', async () => {
    const agent = fakeAgent([{ ...POST, viewer: { like: `at://${B}/app.bsky.feed.like/1`, repost: undefined } }])
    expect(await loadPostState(asAgent(agent), POST.uri)).toEqual({
      found: true,
      like: `at://${B}/app.bsky.feed.like/1`,
      repost: undefined,
    })
    expect(agent.getPosts).toHaveBeenCalledWith({ uris: [POST.uri] })
  })

  it('見えない投稿 (ブロック・削除) は found: false', async () => {
    expect(await loadPostState(asAgent(fakeAgent([])), POST.uri)).toEqual({ found: false })
  })
})

describe('別のアカウントでいいね・リポストを切り替える', () => {
  it('いいね・リポストをそのアカウントで作る', async () => {
    const agent = fakeAgent()
    const liked = await toggleAs(asAgent(agent), POST, { found: true }, 'like')
    expect(agent.like).toHaveBeenCalledWith(POST.uri, POST.cid)
    expect(liked.like).toBe(`at://${B}/app.bsky.feed.like/3klike222222`)
    const reposted = await toggleAs(asAgent(agent), POST, liked, 'repost')
    expect(agent.repost).toHaveBeenCalledWith(POST.uri, POST.cid)
    expect(reposted).toMatchObject({ like: liked.like, repost: `at://${B}/app.bsky.feed.repost/3krepost2222` })
  })

  it('済みなら取り消す', async () => {
    const agent = fakeAgent()
    const like = `at://${B}/app.bsky.feed.like/3klike222222`
    const repost = `at://${B}/app.bsky.feed.repost/3krepost2222`
    expect((await toggleAs(asAgent(agent), POST, { found: true, like }, 'like')).like).toBeUndefined()
    expect(agent.deleteLike).toHaveBeenCalledWith(like)
    expect((await toggleAs(asAgent(agent), POST, { found: true, repost }, 'repost')).repost).toBeUndefined()
    expect(agent.deleteRepost).toHaveBeenCalledWith(repost)
  })

  it('別のアカウントのレコードは消さない (取り違えの防止)', async () => {
    const agent = fakeAgent()
    await expect(toggleAs(asAgent(agent), POST, { found: true, like: `at://${OTHER}/app.bsky.feed.like/1` }, 'like')).rejects.toThrow()
    expect(agent.deleteLike).not.toHaveBeenCalled()
    expect(isOwnRecord('not a uri', B)).toBe(false)
    expect(isOwnRecord(`at://${B}/app.bsky.feed.like/1`, B)).toBe(true)
  })
})

describe('数の増減と二重実行の防止', () => {
  it('数を増減し、0 より小さくしない', () => {
    const post = { likeCount: 1, repostCount: undefined as number | undefined }
    adjustCount(post, 'like', 1)
    adjustCount(post, 'repost', -1)
    expect(post).toEqual({ likeCount: 2, repostCount: 0 })
  })

  it('同じ操作が処理中なら 2 回目は実行しない', async () => {
    const guard = createActionGuard()
    let release!: () => void
    const fn = vi.fn(() => new Promise<string>((r) => (release = () => r('done'))))
    const first = guard.run('b like', fn)
    expect(guard.has('b like')).toBe(true)
    expect(await guard.run('b like', fn)).toBeUndefined()
    // 別の操作は並べて実行できる
    expect(await guard.run('b repost', async () => 'other')).toBe('other')
    release()
    expect(await first).toBe('done')
    expect(fn).toHaveBeenCalledTimes(1)
    expect(guard.has('b like')).toBe(false)
  })
})

describe('操作した結果を覚えておく (AppView の反映待ちでの二重作成を防ぐ)', () => {
  it('覚えている間は、取り直した値より操作した結果を使う', () => {
    let t = 0
    const recent = createRecentStates(1000, () => t)
    const like = `at://${B}/app.bsky.feed.like/3klike222222`
    recent.remember(B, POST.uri, { found: true, like })
    // AppView はまだ反映していない
    expect(recent.prefer(B, POST.uri, { found: true })).toEqual({ found: true, like, repost: undefined })
    // ほかのアカウントには使わない
    expect(recent.prefer(OTHER, POST.uri, { found: true })).toEqual({ found: true })
    // 取り消した結果も優先する
    recent.remember(B, POST.uri, { found: true })
    expect(recent.prefer(B, POST.uri, { found: true, like })).toEqual({ found: true, like: undefined, repost: undefined })
    // 見えなくなった投稿は取り直した値
    expect(recent.prefer(B, POST.uri, { found: false })).toEqual({ found: false })
    // 時間が過ぎたら取り直した値
    t = 2000
    expect(recent.prefer(B, POST.uri, { found: true, like })).toEqual({ found: true, like })
  })
})
