import { afterEach, describe, expect, it, vi } from 'vitest'
import { videoCidOf, videoFileName } from '@/lib/post'
import { blobUrl } from '@/lib/identity'
import { fetchVideo } from '@/lib/videoDownload'
import type { PostView } from '@/types'

vi.mock('@/lib/agent', () => ({ resolvePds: async () => 'https://pds.test' }))

const CID = 'bafkreiapzmyzxc72yow7zhko4fgykat7ppbcvnz4wv7okwcwnesbasy5um'
const DID = 'did:plc:z72i7hdynmk6r22z27h6tvur'
const video = { $type: 'app.bsky.embed.video#view', cid: CID, playlist: 'https://video.bsky.app/x.m3u8' }

describe('動画のダウンロード', () => {
  it('投稿・引用に添付した動画の CID を取り出す', () => {
    expect(videoCidOf({ embed: video })).toBe(CID)
    expect(videoCidOf({ embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: video } as never })).toBe(CID)
    expect(videoCidOf({ embed: { $type: 'app.bsky.embed.images#view' } })).toBe(null)
    expect(videoCidOf({})).toBe(null)
  })
  it('CID の形式でないものは使わない', () => {
    expect(videoCidOf({ embed: { ...video, cid: '../../evil?x=1' } as never })).toBe(null)
    expect(videoCidOf({ embed: { ...video, cid: 1 } as never })).toBe(null)
  })
  it('投稿者の PDS の getBlob の URL', () => {
    const url = new URL(blobUrl('https://puffball.us-east.host.bsky.network', DID, CID))
    expect(url.origin + url.pathname).toBe('https://puffball.us-east.host.bsky.network/xrpc/com.atproto.sync.getBlob')
    expect(url.searchParams.get('did')).toBe(DID)
    expect(url.searchParams.get('cid')).toBe(CID)
  })
  it('保存するファイル名', () => {
    expect(videoFileName('bsky.app', `at://${DID}/app.bsky.feed.post/3n2opitysuc2j`)).toBe('bsky.app-3n2opitysuc2j.mp4')
    expect(videoFileName('a/b', 'x')).toBe('a_b-x.mp4')
  })
})

describe('動画の取得が止まったとき (#274)', () => {
  const post = {
    uri: `at://${DID}/app.bsky.feed.post/3n2opitysuc2j`,
    author: { did: DID, handle: 'bsky.app' },
    embed: video,
  } as unknown as PostView
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  /** 25 秒ごとに 1 つずつ届き、そのあと終わる・止まる応答 */
  function slow(parts: number, end: 'close' | 'stall') {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', async (_: string, { signal }: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          signal!.addEventListener('abort', () => c.error(signal!.reason))
          for (let i = 1; i <= parts; i++) setTimeout(() => c.enqueue(new Uint8Array([i])), i * 25_000)
          if (end === 'close') setTimeout(() => c.close(), parts * 25_000 + 1)
        },
      })
      return new Response(body)
    })
    return fetchVideo(post).then(
      (v) => v.blob.size,
      (e: Error) => e.name,
    )
  }

  it('時間がかかっても、届いている間は続ける', async () => {
    const result = slow(4, 'close')
    await vi.advanceTimersByTimeAsync(101_000)
    expect(await result).toBe(4)
  })

  it('30 秒なにも届かなければ、失敗にする', async () => {
    const result = slow(1, 'stall')
    await vi.advanceTimersByTimeAsync(56_000)
    expect(await result).toBe('TimeoutError')
  })
})
