import { resolvePds } from '@/lib/agent'
import { blobUrl } from '@/lib/identity'
import { videoCidOf, videoFileName } from '@/lib/post'
import type { PostView } from '@/types'

/**
 * 投稿の動画を、投稿者の PDS から元のファイル (mp4) のまま保存する。
 * (再生用の HLS ではなく、com.atproto.sync.getBlob で投稿時の blob を取得する。認証は不要)
 */
export async function downloadVideo(post: PostView): Promise<void> {
  const cid = videoCidOf(post)
  if (!cid) throw new Error('No video')
  const pds = await resolvePds(post.author.did)
  const res = await fetch(blobUrl(pds, post.author.did, cid))
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const blob = await res.blob()
  // 別のオリジンの URL には download 属性が効かないため、いったん Blob にしてから保存する
  const url = URL.createObjectURL(new Blob([blob], { type: 'video/mp4' }))
  const a = document.createElement('a')
  a.href = url
  a.download = videoFileName(post.author.handle, post.uri)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
