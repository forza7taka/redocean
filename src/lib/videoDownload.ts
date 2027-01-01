import { resolvePds } from '@/lib/agent'
import { blobUrl } from '@/lib/identity'
import { videoCidOf, videoFileName } from '@/lib/post'
import type { PostView } from '@/types'

/**
 * 投稿の動画を、投稿者の PDS から元のファイル (mp4) のまま取得する (保存は saveFile)。
 * (再生用の HLS ではなく、com.atproto.sync.getBlob で投稿時の blob を取得する。認証は不要)
 */
export async function fetchVideo(post: PostView): Promise<{ blob: Blob; name: string }> {
  const cid = videoCidOf(post)
  if (!cid) throw new Error('No video')
  const pds = await resolvePds(post.author.did)
  const res = await fetch(blobUrl(pds, post.author.did, cid))
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const blob = await res.blob()
  return { blob: new Blob([blob], { type: 'video/mp4' }), name: videoFileName(post.author.handle, post.uri) }
}
