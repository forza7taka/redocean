/**
 * 他人が決めた相手 (did:web のホスト・他の人の PDS) から読むときの fetch。
 * 応答を返さない・少しずつ返し続ける・巨大な応答を返す相手でも、時間切れと大きさの上限で必ず止まる。
 * 大きさは content-length がない応答 (chunked) でも、読みながら数えて打ち切る。
 */

export class ResponseTooLargeError extends Error {
  constructor() {
    super('Response too large')
    this.name = 'ResponseTooLargeError'
  }
}

export interface LimitedResponse {
  ok: boolean
  status: number
  text: string
}

export async function fetchLimited(
  url: string | URL,
  init: RequestInit = {},
  { timeoutMs, maxBytes }: { timeoutMs: number; maxBytes: number },
): Promise<LimitedResponse> {
  const signal = init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs)
  const res = await fetch(url, { ...init, signal })
  const length = Number(res.headers.get('content-length'))
  if (Number.isFinite(length) && length > maxBytes) {
    await res.body?.cancel().catch(() => undefined)
    throw new ResponseTooLargeError()
  }
  if (!res.body) return { ok: res.ok, status: res.status, text: await res.text() }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw new ResponseTooLargeError()
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    bytes.set(c, offset)
    offset += c.byteLength
  }
  return { ok: res.ok, status: res.status, text: new TextDecoder().decode(bytes) }
}
