import { AtUri } from '@atproto/api'
import { useAgent } from '@/lib/agent'
import type { AnyProfileView, GeneratorView, PostView } from '@/types'

/** 通信中を表す viewer の仮の値 (連打時の二重リクエストを防ぐ) */
const PENDING = 'pending'

type Likeable = PostView | GeneratorView

/** 処理中のプロフィール (フォロー・ミュート・ブロックの連打による二重実行を防ぐ) */
const inFlight = new WeakSet<object>()

async function exclusive(subject: object, fn: () => Promise<void>): Promise<void> {
  if (inFlight.has(subject)) return
  inFlight.add(subject)
  try {
    await fn()
  } finally {
    inFlight.delete(subject)
  }
}

function viewerOf<T extends { viewer?: object }>(subject: T): NonNullable<T['viewer']> {
  if (!subject.viewer) subject.viewer = {} as NonNullable<T['viewer']>
  return subject.viewer as NonNullable<T['viewer']>
}

/** いいねの切り替え (post / feedGenerator どちらも viewer.like を持つ) */
export async function toggleLike(subject: Likeable): Promise<void> {
  const agent = useAgent()
  const viewer = viewerOf(subject) as { like?: string }
  if (viewer.like === PENDING) return
  if (viewer.like) {
    const uri = viewer.like
    viewer.like = undefined
    subject.likeCount = Math.max(0, (subject.likeCount ?? 1) - 1)
    try {
      await agent.deleteLike(uri)
    } catch (e) {
      viewer.like = uri
      subject.likeCount = (subject.likeCount ?? 0) + 1
      throw e
    }
  } else {
    viewer.like = PENDING
    subject.likeCount = (subject.likeCount ?? 0) + 1
    try {
      const res = await agent.like(subject.uri, subject.cid)
      viewer.like = res.uri
    } catch (e) {
      viewer.like = undefined
      subject.likeCount = Math.max(0, (subject.likeCount ?? 1) - 1)
      throw e
    }
  }
}

export async function toggleRepost(post: PostView): Promise<void> {
  const agent = useAgent()
  const viewer = viewerOf(post)
  if (viewer.repost === PENDING) return
  if (viewer.repost) {
    const uri = viewer.repost
    viewer.repost = undefined
    post.repostCount = Math.max(0, (post.repostCount ?? 1) - 1)
    try {
      await agent.deleteRepost(uri)
    } catch (e) {
      viewer.repost = uri
      post.repostCount = (post.repostCount ?? 0) + 1
      throw e
    }
  } else {
    viewer.repost = PENDING
    post.repostCount = (post.repostCount ?? 0) + 1
    try {
      const res = await agent.repost(post.uri, post.cid)
      viewer.repost = res.uri
    } catch (e) {
      viewer.repost = undefined
      post.repostCount = Math.max(0, (post.repostCount ?? 1) - 1)
      throw e
    }
  }
}

export async function deletePost(uri: string): Promise<void> {
  await useAgent().deletePost(uri)
}

export function toggleFollow(profile: AnyProfileView): Promise<void> {
  return exclusive(profile, () => doToggleFollow(profile))
}

async function doToggleFollow(profile: AnyProfileView): Promise<void> {
  const agent = useAgent()
  const viewer = viewerOf(profile)
  const counted = profile as { followersCount?: number }
  if (viewer.following === PENDING) return
  if (viewer.following) {
    await agent.deleteFollow(viewer.following)
    viewer.following = undefined
    if (counted.followersCount !== undefined) counted.followersCount = Math.max(0, counted.followersCount - 1)
  } else {
    viewer.following = PENDING
    try {
      const res = await agent.follow(profile.did)
      viewer.following = res.uri
      if (counted.followersCount !== undefined) counted.followersCount += 1
    } catch (e) {
      viewer.following = undefined
      throw e
    }
  }
}

export function toggleMute(profile: AnyProfileView): Promise<void> {
  return exclusive(profile, () => doToggleMute(profile))
}

async function doToggleMute(profile: AnyProfileView): Promise<void> {
  const agent = useAgent()
  const viewer = viewerOf(profile)
  if (viewer.muted) {
    await agent.unmute(profile.did)
    viewer.muted = false
  } else {
    await agent.mute(profile.did)
    viewer.muted = true
  }
}

export function toggleBlock(profile: AnyProfileView): Promise<void> {
  return exclusive(profile, () => doToggleBlock(profile))
}

async function doToggleBlock(profile: AnyProfileView): Promise<void> {
  const agent = useAgent()
  const viewer = viewerOf(profile)
  const repo = agent.session?.did
  if (!repo) throw new Error('Not logged in')
  if (viewer.blocking) {
    const { rkey } = new AtUri(viewer.blocking)
    await agent.app.bsky.graph.block.delete({ repo, rkey })
    viewer.blocking = undefined
  } else {
    const res = await agent.app.bsky.graph.block.create({ repo }, { subject: profile.did, createdAt: new Date().toISOString() })
    viewer.blocking = res.uri
  }
}
