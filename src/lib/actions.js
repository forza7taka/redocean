import { AtUri } from '@atproto/api'
import { useAgent } from '@/lib/agent'

function ensureViewer(subject) {
  if (!subject.viewer) subject.viewer = {}
  return subject.viewer
}

/** いいねの切り替え (post / feedGenerator どちらも viewer.like を持つ) */
export async function toggleLike(subject) {
  const agent = useAgent()
  const viewer = ensureViewer(subject)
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
    viewer.like = 'pending'
    subject.likeCount = (subject.likeCount ?? 0) + 1
    try {
      const res = await agent.like(subject.uri, subject.cid)
      viewer.like = res.uri
    } catch (e) {
      viewer.like = undefined
      subject.likeCount = Math.max(0, subject.likeCount - 1)
      throw e
    }
  }
}

export async function toggleRepost(post) {
  const agent = useAgent()
  const viewer = ensureViewer(post)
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
    viewer.repost = 'pending'
    post.repostCount = (post.repostCount ?? 0) + 1
    try {
      const res = await agent.repost(post.uri, post.cid)
      viewer.repost = res.uri
    } catch (e) {
      viewer.repost = undefined
      post.repostCount = Math.max(0, post.repostCount - 1)
      throw e
    }
  }
}

export async function deletePost(uri) {
  await useAgent().deletePost(uri)
}

export async function toggleFollow(profile) {
  const agent = useAgent()
  const viewer = ensureViewer(profile)
  if (viewer.following) {
    await agent.deleteFollow(viewer.following)
    viewer.following = undefined
    profile.followersCount = Math.max(0, (profile.followersCount ?? 1) - 1)
  } else {
    const res = await agent.follow(profile.did)
    viewer.following = res.uri
    profile.followersCount = (profile.followersCount ?? 0) + 1
  }
}

export async function toggleMute(profile) {
  const agent = useAgent()
  const viewer = ensureViewer(profile)
  if (viewer.muted) {
    await agent.unmute(profile.did)
    viewer.muted = false
  } else {
    await agent.mute(profile.did)
    viewer.muted = true
  }
}

export async function toggleBlock(profile) {
  const agent = useAgent()
  const viewer = ensureViewer(profile)
  const repo = agent.session.did
  if (viewer.blocking) {
    const { rkey } = new AtUri(viewer.blocking)
    await agent.app.bsky.graph.block.delete({ repo, rkey })
    viewer.blocking = undefined
  } else {
    const res = await agent.app.bsky.graph.block.create(
      { repo },
      { subject: profile.did, createdAt: new Date().toISOString() },
    )
    viewer.blocking = res.uri
  }
}
