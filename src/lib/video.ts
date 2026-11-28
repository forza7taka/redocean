import { AtpAgent } from '@atproto/api'
import type { $Typed, Agent, AppBskyEmbedVideo, AppBskyVideoDefs, BlobRef } from '@atproto/api'
import { pdsServiceDid } from '@/lib/identity'

/**
 * 動画の投稿 (公式アプリと同じ手順):
 * 1. PDS に com.atproto.server.getServiceAuth で、動画サービス用の短期トークンをもらう
 *    (aud = 自分の PDS の did:web、lxm = com.atproto.repo.uploadBlob)
 * 2. 動画サービス (video.bsky.app) の app.bsky.video.uploadVideo に送る
 *    (動画サービスがエンコード・検査し、そのトークンで自分の PDS に blob を保存する)
 * 3. app.bsky.video.getJobStatus で完了を待ち、返ってきた blob を app.bsky.embed.video で投稿に付ける
 */
export const VIDEO_SERVICE = 'https://video.bsky.app'
export const VIDEO_SERVICE_DID = 'did:web:video.bsky.app'
/**
 * 1 本のファイルサイズの上限。
 * lexicon (app.bsky.embed.video) の maxSize は 300MB だが、公式アプリの上限 (100MB) に合わせる
 * (それを超えると動画サービスや PDS で拒否されることがある)。
 */
export const MAX_VIDEO_BYTES = 100_000_000
/** 長さの上限 (秒)。公式アプリと同じ 3 分 */
export const MAX_VIDEO_SECONDS = 180
/** ALT の文字数 (画像と同じく、入力欄で制限する) */
export const MAX_VIDEO_ALT = 2000
/**
 * 動画サービスが受け付ける形式 (公式アプリと同じ)。
 * GIF も動画サービスで MP4 に変換されるため、動画として送り、presentation: 'gif' を付ける。
 */
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/mpeg', 'image/gif']

const POLL_INTERVAL = 1500
const POLL_TIMEOUT = 10 * 60 * 1000

export type VideoProblem = 'type' | 'size' | 'duration'

export interface VideoInfo {
  type: string
  size: number
  /** 秒 (GIF など読めない場合は null) */
  duration: number | null
}

/** 投稿できない動画なら理由を返す */
export function checkVideo(info: VideoInfo): VideoProblem | null {
  if (!VIDEO_TYPES.includes(info.type)) return 'type'
  if (info.size <= 0 || info.size > MAX_VIDEO_BYTES) return 'size'
  if (info.duration !== null && info.duration > MAX_VIDEO_SECONDS + 0.5) return 'duration'
  return null
}

export function isGif(type: string) {
  return type === 'image/gif'
}

const EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/mpeg': 'mpeg',
  'image/gif': 'gif',
}

/** アップロード時のファイル名 (動画サービスは拡張子で形式を見るため、元の名前は使わずに作る) */
export function uploadName(type: string, random = Math.random().toString(36).slice(2, 14)): string {
  return `${random}.${EXT[type] ?? 'mp4'}`
}

export function uploadVideoUrl(did: string, name: string): string {
  const url = new URL('/xrpc/app.bsky.video.uploadVideo', VIDEO_SERVICE)
  url.searchParams.set('did', did)
  url.searchParams.set('name', name)
  return url.href
}

export type JobProgress =
  | { done: false; failed: false; progress: number | null }
  | { done: true; failed: false; blob: BlobRef }
  | { done: false; failed: true; message: string }

/** 動画サービスの処理状況を読む */
export function readJobStatus(status: AppBskyVideoDefs.JobStatus): JobProgress {
  if (status.state === 'JOB_STATE_FAILED' || status.error) {
    return { done: false, failed: true, message: status.message || status.error || status.failureCode || 'failed' }
  }
  if (status.blob) return { done: true, failed: false, blob: status.blob }
  return { done: false, failed: false, progress: typeof status.progress === 'number' ? status.progress : null }
}

/**
 * uploadVideo の応答から処理状況を取り出す。
 * 同じ動画を送り直したときは 409 で { jobId, error: 'already_exists' } が返るため、その jobId を使う。
 */
export function jobFromUploadResponse(body: unknown): AppBskyVideoDefs.JobStatus | null {
  if (!body || typeof body !== 'object') return null
  const b = body as { jobStatus?: AppBskyVideoDefs.JobStatus } & Partial<AppBskyVideoDefs.JobStatus>
  const job = b.jobStatus ?? b
  if (typeof job.jobId !== 'string' || !job.jobId) return null
  const { error, ...rest } = job
  return {
    ...rest,
    // 「送信済み」は失敗ではないので、エラーとして扱わない
    ...(error && error !== 'already_exists' ? { error } : {}),
    jobId: job.jobId,
    did: job.did ?? '',
    state: job.state ?? 'JOB_STATE_CREATED',
  } as AppBskyVideoDefs.JobStatus
}

export interface VideoEmbedInput {
  blob: BlobRef
  alt: string
  aspectRatio?: { width: number; height: number } | null
  gif?: boolean
}

/** app.bsky.embed.video を作る */
export function buildVideoEmbed(input: VideoEmbedInput): $Typed<AppBskyEmbedVideo.Main> {
  const embed: $Typed<AppBskyEmbedVideo.Main> = { $type: 'app.bsky.embed.video', video: input.blob }
  const alt = input.alt.trim()
  if (alt) embed.alt = alt
  const ar = input.aspectRatio
  if (ar && Number.isInteger(ar.width) && Number.isInteger(ar.height) && ar.width > 0 && ar.height > 0) {
    embed.aspectRatio = { width: ar.width, height: ar.height }
  }
  if (input.gif) embed.presentation = 'gif'
  return embed
}

// ---- 通信 ----

export type UploadPhase = 'uploading' | 'processing'

export interface UploadVideoOptions {
  /** 自分の PDS の URL (サービス認証の aud に使う) */
  pdsUrl: string
  onProgress?: (phase: UploadPhase, percent: number | null) => void
  signal?: AbortSignal
}

export class VideoUploadError extends Error {
  constructor(
    message: string,
    readonly reason: 'limit' | 'upload' | 'processing' | 'timeout',
  ) {
    super(message)
  }
}

/** 動画サービス用の短期トークン (30 分) を PDS に発行してもらう */
async function serviceAuth(agent: Agent, aud: string, lxm: string): Promise<string> {
  const { data } = await agent.com.atproto.server.getServiceAuth({ aud, lxm, exp: Math.floor(Date.now() / 1000) + 30 * 60 })
  return data.token
}

/** 動画サービスにつなぐ Agent (認証は呼び出しごとにヘッダーで渡す) */
const videoAgent = () => new AtpAgent({ service: VIDEO_SERVICE })

/** 今日あと何本・何バイト投稿できるか (app.bsky.video.getUploadLimits) */
export async function getUploadLimits(agent: Agent) {
  const token = await serviceAuth(agent, VIDEO_SERVICE_DID, 'app.bsky.video.getUploadLimits')
  const { data } = await videoAgent().app.bsky.video.getUploadLimits({}, { headers: { authorization: `Bearer ${token}` } })
  return data
}

function send(url: string, file: Blob, token: string, options: UploadVideoOptions): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    // 進み具合を表示するため、fetch ではなく XMLHttpRequest を使う
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) options.onProgress?.('uploading', Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      let body: unknown = null
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        // 本文が JSON でなくても状態コードで判断する
      }
      resolve({ status: xhr.status, body })
    }
    xhr.onerror = () => reject(new VideoUploadError('Network error', 'upload'))
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'))
    options.signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(file)
  })
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })

/** 動画を動画サービスに送り、処理が終わったら投稿に付ける blob を返す */
export async function uploadVideo(agent: Agent, file: Blob, options: UploadVideoOptions): Promise<BlobRef> {
  const did = agent.assertDid
  const limits = await getUploadLimits(agent)
  if (!limits.canUpload) throw new VideoUploadError(limits.message || limits.error || 'Upload limit reached', 'limit')
  if (typeof limits.remainingDailyBytes === 'number' && file.size > limits.remainingDailyBytes) {
    throw new VideoUploadError(limits.message || 'Daily upload limit reached', 'limit')
  }

  const token = await serviceAuth(agent, pdsServiceDid(options.pdsUrl), 'com.atproto.repo.uploadBlob')
  options.onProgress?.('uploading', 0)
  const res = await send(uploadVideoUrl(did, uploadName(file.type)), file, token, options)
  const job = jobFromUploadResponse(res.body)
  if (!job || (res.status >= 400 && res.status !== 409)) {
    const b = res.body as { message?: string; error?: string } | null
    throw new VideoUploadError(b?.message || b?.error || `HTTP ${res.status}`, 'upload')
  }

  const service = videoAgent()
  const started = Date.now()
  let status: AppBskyVideoDefs.JobStatus = job
  for (;;) {
    const state = readJobStatus(status)
    if (state.done) return state.blob
    if (state.failed) throw new VideoUploadError(state.message, 'processing')
    options.onProgress?.('processing', state.progress)
    if (Date.now() - started > POLL_TIMEOUT) throw new VideoUploadError('Timed out', 'timeout')
    await wait(POLL_INTERVAL, options.signal)
    const { data } = await service.app.bsky.video.getJobStatus({ jobId: job.jobId })
    status = data.jobStatus
  }
}

/** 動画 (または GIF) の長さと大きさを読む */
export function readVideoMeta(file: Blob): Promise<{ duration: number | null; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const done = (v: { duration: number | null; width: number; height: number } | Error) => {
      URL.revokeObjectURL(url)
      if (v instanceof Error) reject(v)
      else resolve(v)
    }
    if (isGif(file.type)) {
      const img = new Image()
      img.onload = () => done({ duration: null, width: img.naturalWidth, height: img.naturalHeight })
      img.onerror = () => done(new Error('Unable to read the file'))
      img.src = url
      return
    }
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () =>
      done({
        duration: Number.isFinite(video.duration) ? video.duration : null,
        width: video.videoWidth,
        height: video.videoHeight,
      })
    video.onerror = () => done(new Error('Unable to read the file'))
    video.src = url
  })
}
