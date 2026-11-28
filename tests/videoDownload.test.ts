import { describe, expect, it } from 'vitest'
import { videoCidOf, videoFileName } from '@/lib/post'
import { blobUrl } from '@/lib/identity'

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
