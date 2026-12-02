import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// スペース (#217): 偽の Agent。公開の repo とスペースへの呼び出しを記録する
const ME = 'did:plc:me'
type Call = { api: string; params: Record<string, unknown> }
const calls: Call[] = []
let spaceRecord: unknown = null
let publicRecord: unknown = null
let spaceExists = false
let spaceError: { status: number; error: string } | null = null

const xrpcError = (status: number, error: string) => Object.assign(new Error(error), { status, error })

vi.mock('@/lib/agent', () => ({
  hasAgent: () => true,
  useAgent: () => ({
    did: ME,
    com: {
      atproto: {
        repo: {
          getRecord: async (params: Record<string, unknown>) => {
            calls.push({ api: 'repo.getRecord', params })
            if (!publicRecord) throw xrpcError(400, 'RecordNotFound')
            return { data: { value: publicRecord } }
          },
          putRecord: async (params: Record<string, unknown>) => {
            calls.push({ api: 'repo.putRecord', params })
            publicRecord = params.record
          },
          deleteRecord: async (params: Record<string, unknown>) => {
            calls.push({ api: 'repo.deleteRecord', params })
            publicRecord = null
          },
        },
        space: {
          getSpace: async (params: Record<string, unknown>) => {
            calls.push({ api: 'space.getSpace', params })
            if (spaceError) throw xrpcError(spaceError.status, spaceError.error)
            if (!spaceExists) throw xrpcError(400, 'SpaceNotFound')
            return { data: { space: params.space } }
          },
          createSpace: async (params: Record<string, unknown>) => {
            calls.push({ api: 'space.createSpace', params })
            spaceExists = true
            return { data: { space: `at:space/${ME}/${String(params.spaceType)}/${String(params.skey)}` } }
          },
          getRecord: async (params: Record<string, unknown>) => {
            calls.push({ api: 'space.getRecord', params })
            if (spaceError) throw xrpcError(spaceError.status, spaceError.error)
            if (!spaceRecord) throw xrpcError(400, 'RecordNotFound')
            return { data: { value: spaceRecord } }
          },
          putRecord: async (params: Record<string, unknown>) => {
            calls.push({ api: 'space.putRecord', params })
            spaceRecord = params.record
          },
          deleteRecord: async (params: Record<string, unknown>) => {
            calls.push({ api: 'space.deleteRecord', params })
            spaceRecord = null
          },
        },
      },
    },
  }),
}))

import {
  CIRCLE_SPACE_TYPE,
  GROUP_SPACE_TYPE,
  PERSONAL_SPACE_TYPE,
  SPACE_SCOPES,
  SpaceUnavailableError,
  classifySpaceError,
  hasSpaceScopes,
  parseSpaceRef,
  personalSpaceRef,
} from '@/lib/space'
import { OAUTH_SCOPE, OAUTH_SCOPE_WITH_SPACES, CLIENT_METADATA } from '@/lib/oauth-env'
import { autoSyncError, deleteRemote, fetchRemote, pushRemote, SYNC_COLLECTION } from '@/lib/settingsSync'
import { useSettingsStore } from '@/stores/settings'

describe('スペースの権限', () => {
  it('どの権限も OAuth の scope-token の文字だけでできている', () => {
    for (const s of SPACE_SCOPES) expect(s).toMatch(/^[\x21\x23-\x5B\x5D-\x7E]+$/)
  })

  it('ふだんのログインでは求めず、client metadata には上限として書く', () => {
    expect(OAUTH_SCOPE).not.toContain('space:')
    expect(CLIENT_METADATA.scope).toBe(OAUTH_SCOPE_WITH_SPACES)
    for (const s of SPACE_SCOPES) expect(OAUTH_SCOPE_WITH_SPACES.split(' ')).toContain(s)
  })

  it('他の人のスペースは redocean の種類に限る (すべての種類の権限は求めない)', () => {
    for (const s of SPACE_SCOPES) {
      const types = [PERSONAL_SPACE_TYPE, CIRCLE_SPACE_TYPE, GROUP_SPACE_TYPE]
      expect(
        types.some((t) => s.startsWith(`space:${t}?`)),
        s,
      ).toBe(true)
    }
  })

  it('付与された権限 (authority が DID に置き換わったもの) を見分ける', () => {
    const granted = [
      'atproto transition:generic',
      `space:${PERSONAL_SPACE_TYPE}?authority=${ME}&collection=x&skey=self`,
      `space:${CIRCLE_SPACE_TYPE}?authority=${ME}&collection=y`,
      `space:${GROUP_SPACE_TYPE}?authority=*&collection=z`,
    ].join(' ')
    expect(hasSpaceScopes(granted)).toBe(true)
    expect(hasSpaceScopes('atproto transition:generic transition:chat.bsky')).toBe(false)
    expect(hasSpaceScopes(`atproto space:${PERSONAL_SPACE_TYPE}?collection=x`)).toBe(false)
    expect(hasSpaceScopes(`space:${PERSONAL_SPACE_TYPE}x space:${CIRCLE_SPACE_TYPE}x space:${GROUP_SPACE_TYPE}x`)).toBe(false)
    expect(hasSpaceScopes(null)).toBe(false)
  })
})

describe('スペースの参照', () => {
  it('組み立てと分解', () => {
    const ref = personalSpaceRef(ME)
    expect(ref).toBe(`at:space/${ME}/${PERSONAL_SPACE_TYPE}/self`)
    expect(parseSpaceRef(ref)).toEqual({ authority: ME, type: PERSONAL_SPACE_TYPE, skey: 'self' })
  })

  it('形の違うものは受け付けない', () => {
    for (const bad of [
      'at://did:plc:me/app.bsky.feed.post/1',
      'at:space/me/org.x.y/self',
      `at:space/${ME}/org.x.y`,
      `at:space/${ME}/org.x.y/a/b`,
      `at:space/${ME}/org.x.y/<script>`,
      42,
      null,
      'at:space/' + 'a'.repeat(600),
    ]) {
      expect(parseSpaceRef(bad), String(bad)).toBe(null)
    }
  })
})

describe('使えない理由の分類', () => {
  it('対応していないサーバー', () => {
    expect(classifySpaceError(xrpcError(404, 'XRPCNotSupported'))?.reason).toBe('unsupported')
    expect(classifySpaceError(xrpcError(501, 'MethodNotImplemented'))?.reason).toBe('unsupported')
  })
  it('権限が足りない', () => {
    expect(classifySpaceError(xrpcError(403, 'ScopeMissingError'))?.reason).toBe('scope')
  })
  it('見つからないだけ・ネットワークの失敗は分類しない', () => {
    expect(classifySpaceError(xrpcError(400, 'RecordNotFound'))).toBe(null)
    expect(classifySpaceError(xrpcError(404, 'SpaceNotFound'))).toBe(null)
    expect(classifySpaceError(new TypeError('Failed to fetch'))).toBe(null)
  })
})

describe('設定の同期をスペースに保存する (#217)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    calls.length = 0
    spaceRecord = null
    publicRecord = null
    spaceExists = false
    spaceError = null
  })

  it('オフのときは従来どおり公開のレコードに保存する', async () => {
    await pushRemote(ME)
    expect(calls.map((c) => c.api)).toEqual(['repo.putRecord'])
    expect(publicRecord).toMatchObject({ $type: SYNC_COLLECTION })
  })

  it('オンのときは公開のレコードにも書き、スペースを作って保存する (公開のものは残す)', async () => {
    useSettingsStore().features.spaceSync = true
    publicRecord = { $type: SYNC_COLLECTION, old: true }
    await pushRemote(ME)
    expect(calls.map((c) => c.api)).toEqual(['repo.putRecord', 'space.getSpace', 'space.createSpace', 'space.putRecord'])
    const create = calls.find((c) => c.api === 'space.createSpace')!.params
    expect(create).toMatchObject({ spaceType: PERSONAL_SPACE_TYPE, skey: 'self', policy: { $type: 'com.atproto.personalspace.policy' } })
    const put = calls.find((c) => c.api === 'space.putRecord')!.params
    expect(put).toMatchObject({ space: personalSpaceRef(ME), repo: ME, collection: SYNC_COLLECTION, rkey: 'self' })
    expect(spaceRecord).toMatchObject({ $type: SYNC_COLLECTION })
    expect(publicRecord).toMatchObject({ $type: SYNC_COLLECTION })
    expect(publicRecord).not.toHaveProperty('old')
  })

  it('スペースに保存できなくても公開のほうは保存し、理由の分かるエラーにする', async () => {
    useSettingsStore().features.spaceSync = true
    spaceError = { status: 403, error: 'ScopeMissingError' }
    await expect(pushRemote(ME)).rejects.toBeInstanceOf(SpaceUnavailableError)
    expect(publicRecord).toMatchObject({ $type: SYNC_COLLECTION })
    expect(calls.some((c) => c.api === 'repo.deleteRecord')).toBe(false)
  })

  it('スペースと公開のうち、新しいほうを読む (スペースになければ公開)', async () => {
    useSettingsStore().features.spaceSync = true
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-01T00:00:00Z' }
    expect(await fetchRemote(ME)).toMatchObject({ updatedAt: '2026-12-01T00:00:00Z' })
    spaceRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-02T00:00:00Z' }
    expect(await fetchRemote(ME)).toMatchObject({ updatedAt: '2026-12-02T00:00:00Z' })
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-03T00:00:00Z' }
    expect(await fetchRemote(ME)).toMatchObject({ updatedAt: '2026-12-03T00:00:00Z' })
  })

  it('スペースを読めなくても、公開のレコードは取り込み、理由は自動の同期のエラーに残す', async () => {
    useSettingsStore().features.spaceSync = true
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-03T00:00:00Z' }
    spaceError = { status: 403, error: 'ScopeMissingError' }
    autoSyncError.value = null
    expect(await fetchRemote(ME)).toMatchObject({ updatedAt: '2026-12-03T00:00:00Z' })
    expect(autoSyncError.value).toBeInstanceOf(SpaceUnavailableError)
  })

  it('削除はスペースと公開の両方', async () => {
    useSettingsStore().features.spaceSync = true
    spaceRecord = { a: 1 }
    publicRecord = { b: 1 }
    await deleteRemote(ME)
    expect(spaceRecord).toBe(null)
    expect(publicRecord).toBe(null)
  })
})
