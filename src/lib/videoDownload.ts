import { resolvePds } from '@/lib/agent'
import { blobUrl } from '@/lib/identity'
import { videoCidOf, videoFileName } from '@/lib/post'
import type { PostView } from '@/types'

/** この時間、データが少しも届かなければあきらめる (全体の時間では切らない。長い動画が失敗するため) */
const STALL_SECONDS = 30

/** 途中で止まった相手をいつまでも待たないように取得する (#274) */
async function fetchUnlessStalled(url: string): Promise<Blob> {
  const abort = new AbortController()
  // 1 秒ずつ数える (アプリを裏に回して JS が止まっていた時間を、届かなかった時間に数えないため)
  let waited = 0
  const timer = setInterval(() => {
    if (++waited >= STALL_SECONDS) abort.abort(new DOMException('Stalled', 'TimeoutError'))
  }, 1000)
  try {
    const res = await fetch(url, { signal: abort.signal })
    waited = 0
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const chunks: Uint8Array<ArrayBuffer>[] = []
    const reader = res.body?.getReader()
    while (reader) {
      const { done, value } = await reader.read()
      waited = 0
      if (done) break
      chunks.push(value)
    }
    return new Blob(chunks, { type: 'video/mp4' })
  } finally {
    clearInterval(timer)
  }
}

/**
 * 投稿の動画を、投稿者の PDS から元のファイル (mp4) のまま取得する (保存は saveFile)。
 * (再生用の HLS ではなく、com.atproto.sync.getBlob で投稿時の blob を取得する。認証は不要)
 */
export async function fetchVideo(post: PostView): Promise<{ blob: Blob; name: string }> {
  const cid = videoCidOf(post)
  if (!cid) throw new Error('No video')
  const pds = await resolvePds(post.author.did)
  return { blob: await fetchUnlessStalled(blobUrl(pds, post.author.did, cid)), name: videoFileName(post.author.handle, post.uri) }
}
