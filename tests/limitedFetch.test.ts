import { afterEach, describe, expect, it, vi } from 'vitest'
import { ResponseTooLargeError, fetchLimited } from '@/lib/limitedFetch'

/** content-length のない (chunked の) 応答を、指定した大きさのかたまりで返し続ける */
function streamingResponse(chunk: number, count: number): Response {
  let sent = 0
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= count) return controller.close()
      sent++
      controller.enqueue(new Uint8Array(chunk))
    },
  })
  return new Response(body, { status: 200 })
}

describe('他人が決めた相手から読む fetch (時間切れと大きさの上限)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('content-length がなくても、読みながら数えて上限で打ち切る', async () => {
    let pulled = 0
    vi.stubGlobal('fetch', async () => {
      const res = streamingResponse(1024, 1_000_000)
      const reader = res.body!.getReader()
      const counted = new ReadableStream<Uint8Array>({
        async pull(c) {
          const { done, value } = await reader.read()
          if (done) return c.close()
          pulled++
          c.enqueue(value)
        },
        cancel: () => reader.cancel(),
      })
      return new Response(counted, { status: 200 })
    })
    await expect(fetchLimited('https://evil.example/x', {}, { timeoutMs: 5000, maxBytes: 10 * 1024 })).rejects.toBeInstanceOf(
      ResponseTooLargeError,
    )
    // 上限を少し超えたところで止まり、全部は読まない
    expect(pulled).toBeLessThan(20)
  })

  it('content-length が上限を超えていれば、読まずに断る', async () => {
    vi.stubGlobal('fetch', async () => new Response('x', { headers: { 'content-length': String(10 * 1024 * 1024) } }))
    await expect(fetchLimited('https://evil.example/x', {}, { timeoutMs: 5000, maxBytes: 1024 })).rejects.toBeInstanceOf(
      ResponseTooLargeError,
    )
  })

  it('上限以内なら本文と状態を返す', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"a":1}', { status: 404 }))
    expect(await fetchLimited('https://ok.example/x', {}, { timeoutMs: 5000, maxBytes: 1024 })).toEqual({
      ok: false,
      status: 404,
      text: '{"a":1}',
    })
  })

  it('時間切れの signal を fetch に渡す', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal('fetch', async (_: unknown, init: RequestInit) => {
      signal = init.signal ?? undefined
      return new Response('ok')
    })
    await fetchLimited('https://ok.example/x', {}, { timeoutMs: 5000, maxBytes: 1024 })
    expect(signal).toBeInstanceOf(AbortSignal)
  })
})
