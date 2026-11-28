/**
 * atproto の identity 仕様 (DID -> DID document -> #atproto_pds) の判定部分。
 * 通信は呼び出し側 (lib/agent.ts の resolvePds) で行い、ここでは URL の組み立てと検証だけを行う。
 */

export interface DidDocument {
  service?: { id: string; type: string; serviceEndpoint: unknown }[]
}

/** DID document の取得先 (did:plc は plc.directory、did:web は /.well-known/did.json) */
export function didDocumentUrl(did: string): string {
  if (did.startsWith('did:plc:')) {
    if (!/^did:plc:[a-z2-7]{24}$/.test(did)) throw new Error(`Invalid did:plc: ${did}`)
    return `https://plc.directory/${did}`
  }
  if (did.startsWith('did:web:')) {
    const host = decodeURIComponent(did.slice('did:web:'.length))
    if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) throw new Error(`Invalid did:web: ${did}`)
    return `https://${host}/.well-known/did.json`
  }
  throw new Error(`Unsupported DID method: ${did}`)
}

/** DID document から PDS の URL (https のみ) を取り出す。見つからなければ null */
export function pdsEndpointFromDidDoc(doc: unknown, did: string): string | null {
  const services = (doc as DidDocument | null)?.service
  if (!Array.isArray(services)) return null
  const pds = services.find((s) => s && (s.id === '#atproto_pds' || s.id === `${did}#atproto_pds`))
  const endpoint = pds?.serviceEndpoint
  if (typeof endpoint !== 'string' || !/^https:\/\/[^/?#\s]+/.test(endpoint)) return null
  try {
    // 末尾の / を取り除いて正規化する
    return new URL(endpoint).origin
  } catch {
    return null
  }
}

/** PDS の URL から、その PDS のサービス DID (did:web:<host>) を作る。サービス認証の aud に使う */
export function pdsServiceDid(pdsUrl: string): string {
  return `did:web:${new URL(pdsUrl).hostname}`
}

/** 投稿者の PDS から blob (元のファイル) を取得する URL (com.atproto.sync.getBlob。認証不要) */
export function blobUrl(pdsUrl: string, did: string, cid: string): string {
  const url = new URL('/xrpc/com.atproto.sync.getBlob', pdsUrl)
  url.searchParams.set('did', did)
  url.searchParams.set('cid', cid)
  return url.href
}
