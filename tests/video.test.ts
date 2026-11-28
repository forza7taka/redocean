import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonToLex, lexicons } from '@atproto/api'
import type { BlobRef } from '@atproto/api'
import type { Agent } from '@atproto/api'
import {
  buildVideoEmbed,
  checkVideo,
  jobFromUploadResponse,
  MAX_VIDEO_BYTES,
  readJobStatus,
  uploadName,
  uploadVideo,
  uploadVideoUrl,
  VIDEO_SERVICE_DID,
} from '@/lib/video'
import { didDocumentUrl, pdsEndpointFromDidDoc, pdsServiceDid } from '@/lib/identity'

const DID = 'did:plc:z72i7hdynmk6r22z27h6tvur'
const CID_STR = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku'
const blob = () => jsonToLex({ $type: 'blob', ref: { $link: CID_STR }, mimeType: 'video/mp4', size: 12345 }) as BlobRef

describe('動画の確認', () => {
  it('lexicon の上限以下に合わせている', () => {
    const def = lexicons.getDef('app.bsky.embed.video') as unknown as { properties: { video: { maxSize: number } } }
    expect(MAX_VIDEO_BYTES).toBeLessThanOrEqual(def.properties.video.maxSize)
  })
  it('形式・大きさ・長さを確かめる', () => {
    expect(checkVideo({ type: 'video/mp4', size: 1000, duration: 10 })).toBe(null)
    expect(checkVideo({ type: 'image/gif', size: 1000, duration: null })).toBe(null)
    expect(checkVideo({ type: 'video/x-msvideo', size: 1000, duration: 10 })).toBe('type')
    expect(checkVideo({ type: 'video/mp4', size: MAX_VIDEO_BYTES + 1, duration: 10 })).toBe('size')
    expect(checkVideo({ type: 'video/mp4', size: 0, duration: 10 })).toBe('size')
    expect(checkVideo({ type: 'video/mp4', size: 1000, duration: 181 })).toBe('duration')
  })
  it('アップロード先の URL とファイル名', () => {
    expect(uploadName('video/quicktime', 'abc')).toBe('abc.mov')
    expect(uploadName('image/gif', 'abc')).toBe('abc.gif')
    const url = new URL(uploadVideoUrl(DID, 'abc.mp4'))
    expect(url.origin + url.pathname).toBe('https://video.bsky.app/xrpc/app.bsky.video.uploadVideo')
    expect(url.searchParams.get('did')).toBe(DID)
    expect(url.searchParams.get('name')).toBe('abc.mp4')
  })
})

describe('動画サービスの処理状況', () => {
  it('完了・失敗・処理中を読み分ける', () => {
    expect(readJobStatus({ jobId: 'j', did: DID, state: 'JOB_STATE_COMPLETED', blob: blob() })).toMatchObject({ done: true })
    expect(readJobStatus({ jobId: 'j', did: DID, state: 'JOB_STATE_FAILED', message: 'bad' })).toEqual({
      done: false,
      failed: true,
      message: 'bad',
    })
    expect(readJobStatus({ jobId: 'j', did: DID, state: 'JOB_STATE_ENCODING', progress: 40 })).toEqual({
      done: false,
      failed: false,
      progress: 40,
    })
  })
  it('送信済みの動画 (409 already_exists) は失敗にしない', () => {
    const job = jobFromUploadResponse({ jobId: 'j1', did: DID, error: 'already_exists', message: 'Video already processed' })!
    expect(job.jobId).toBe('j1')
    expect(readJobStatus(job).failed).toBe(false)
    expect(jobFromUploadResponse({ jobStatus: { jobId: 'j2', did: DID, state: 'JOB_STATE_CREATED' } })!.jobId).toBe('j2')
    expect(jobFromUploadResponse({ error: 'Unauthorized' })).toBe(null)
    expect(jobFromUploadResponse(null)).toBe(null)
  })
})

describe('buildVideoEmbed', () => {
  it('lexicon に合う投稿レコードになる', () => {
    const embed = buildVideoEmbed({ blob: blob(), alt: ' 猫の動画 ', aspectRatio: { width: 1920, height: 1080 } })
    expect(embed).toMatchObject({ $type: 'app.bsky.embed.video', alt: '猫の動画', aspectRatio: { width: 1920, height: 1080 } })
    expect(embed.presentation).toBeUndefined()
    const record = { $type: 'app.bsky.feed.post', text: '動画', createdAt: new Date().toISOString(), embed }
    expect(() => lexicons.assertValidRecord('app.bsky.feed.post', record)).not.toThrow()
  })
  it('GIF は presentation: gif、不正な縦横比と空の ALT は付けない', () => {
    const embed = buildVideoEmbed({ blob: blob(), alt: '  ', aspectRatio: { width: 0, height: 10 }, gif: true })
    expect(embed.presentation).toBe('gif')
    expect(embed.alt).toBeUndefined()
    expect(embed.aspectRatio).toBeUndefined()
  })
  it('引用と一緒に付けられる (recordWithMedia)', () => {
    const record = {
      $type: 'app.bsky.feed.post',
      text: '',
      createdAt: new Date().toISOString(),
      embed: {
        $type: 'app.bsky.embed.recordWithMedia',
        record: { $type: 'app.bsky.embed.record', record: { uri: `at://${DID}/app.bsky.feed.post/3kxxxxxxxxx2a`, cid: CID_STR } },
        media: buildVideoEmbed({ blob: blob(), alt: '' }),
      },
    }
    expect(() => lexicons.assertValidRecord('app.bsky.feed.post', record)).not.toThrow()
  })
})

describe('PDS の解決', () => {
  it('DID document の取得先', () => {
    expect(didDocumentUrl(DID)).toBe(`https://plc.directory/${DID}`)
    expect(didDocumentUrl('did:web:example.com')).toBe('https://example.com/.well-known/did.json')
    expect(() => didDocumentUrl('did:web:evil.com/path')).toThrow()
    expect(() => didDocumentUrl('did:plc:../../x')).toThrow()
    expect(() => didDocumentUrl('did:key:abc')).toThrow()
  })
  it('#atproto_pds の https の URL だけを取り出す', () => {
    const doc = (endpoint: unknown, id = '#atproto_pds') => ({
      service: [{ id, type: 'AtprotoPersonalDataServer', serviceEndpoint: endpoint }],
    })
    expect(pdsEndpointFromDidDoc(doc('https://morel.us-east.host.bsky.network/'), DID)).toBe('https://morel.us-east.host.bsky.network')
    expect(pdsEndpointFromDidDoc(doc('https://pds.example:8443', `${DID}#atproto_pds`), DID)).toBe('https://pds.example:8443')
    expect(pdsEndpointFromDidDoc(doc('http://pds.example'), DID)).toBe(null)
    expect(pdsEndpointFromDidDoc(doc('javascript:alert(1)'), DID)).toBe(null)
    expect(pdsEndpointFromDidDoc(doc({ uri: 'x' }), DID)).toBe(null)
    expect(pdsEndpointFromDidDoc(doc('https://x.example', '#other'), DID)).toBe(null)
    expect(pdsEndpointFromDidDoc({}, DID)).toBe(null)
    expect(pdsEndpointFromDidDoc(null, DID)).toBe(null)
  })
  it('PDS のサービス DID (サービス認証の aud)', () => {
    expect(pdsServiceDid('https://morel.us-east.host.bsky.network')).toBe('did:web:morel.us-east.host.bsky.network')
  })
})

describe('uploadVideo', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('サービス認証 → 送信 → 完了待ちの順に行い、blob を返す', async () => {
    const auths: { aud: string; lxm?: string }[] = []
    const agent = {
      assertDid: DID,
      com: {
        atproto: {
          server: {
            getServiceAuth: async (p: { aud: string; lxm?: string }) => {
              auths.push(p)
              return { data: { token: `token-${p.lxm}` } }
            },
          },
        },
      },
    } as unknown as Agent
    const fetched: string[] = []
    let polls = 0
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
      fetched.push(url.pathname)
      const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
      if (url.pathname.endsWith('getUploadLimits')) {
        const auth = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).get('authorization')
        expect(auth).toBe('Bearer token-app.bsky.video.getUploadLimits')
        return json({ canUpload: true, remainingDailyBytes: 1e9 })
      }
      polls++
      return json({
        jobStatus:
          polls < 2
            ? { jobId: 'j1', did: DID, state: 'JOB_STATE_ENCODING', progress: 50 }
            : {
                jobId: 'j1',
                did: DID,
                state: 'JOB_STATE_COMPLETED',
                blob: { $type: 'blob', ref: { $link: CID_STR }, mimeType: 'video/mp4', size: 3 },
              },
      })
    })
    const sent: { url: string; headers: Record<string, string> }[] = []
    class FakeXhr {
      upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {}
      status = 0
      responseText = ''
      onload?: () => void
      onerror?: () => void
      onabort?: () => void
      private url = ''
      private headers: Record<string, string> = {}
      open(_method: string, url: string) {
        this.url = url
      }
      setRequestHeader(k: string, v: string) {
        this.headers[k] = v
      }
      abort() {}
      send() {
        sent.push({ url: this.url, headers: this.headers })
        this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 })
        this.status = 200
        this.responseText = JSON.stringify({ jobStatus: { jobId: 'j1', did: DID, state: 'JOB_STATE_CREATED' } })
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const phases: string[] = []
    const promise = uploadVideo(agent, new Blob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' }), {
      pdsUrl: 'https://morel.us-east.host.bsky.network',
      onProgress: (phase, n) => phases.push(`${phase}:${n}`),
    })
    await vi.runAllTimersAsync()
    const result = await promise
    vi.useRealTimers()

    expect(result.ref.toString()).toBe(CID_STR)
    expect(auths).toEqual([
      expect.objectContaining({ aud: VIDEO_SERVICE_DID, lxm: 'app.bsky.video.getUploadLimits' }),
      expect.objectContaining({ aud: 'did:web:morel.us-east.host.bsky.network', lxm: 'com.atproto.repo.uploadBlob' }),
    ])
    expect(sent[0].url).toMatch(/^https:\/\/video\.bsky\.app\/xrpc\/app\.bsky\.video\.uploadVideo\?did=did%3Aplc%3A/)
    expect(sent[0].headers.Authorization).toBe('Bearer token-com.atproto.repo.uploadBlob')
    expect(sent[0].headers['Content-Type']).toBe('video/mp4')
    expect(phases).toContain('uploading:50')
    expect(phases).toContain('processing:50')
    expect(fetched.filter((p) => p.endsWith('getJobStatus')).length).toBe(2)
  })

  it('投稿できる上限を超えていれば送らない', async () => {
    const agent = {
      assertDid: DID,
      com: { atproto: { server: { getServiceAuth: async () => ({ data: { token: 't' } }) } } },
    } as unknown as Agent
    vi.stubGlobal(
      'fetch',
      async () => new Response(JSON.stringify({ canUpload: false, message: 'limit' }), { headers: { 'content-type': 'application/json' } }),
    )
    await expect(uploadVideo(agent, new Blob(['x'], { type: 'video/mp4' }), { pdsUrl: 'https://pds.example' })).rejects.toMatchObject({
      reason: 'limit',
    })
  })
})
