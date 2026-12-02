import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// スペース (#217): 偽の Agent。公開の repo とスペースへの呼び出しを記録する
const ME = 'did:plc:me'
type Call = { api: string; params: Record<string, unknown> }
const calls: Call[] = []
let spaceRecord: unknown = null
let publicRecord: unknown = null
let spaceExists = false
let spaceError: { status: number; error?: string } | null = null

const xrpcError = (status: number, error?: string) => Object.assign(new Error(error ?? 'Failed to parse response body'), { status, error })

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
import {
  SpaceSettingsReadError,
  SpaceSettingsUnreadableError,
  deleteRemote,
  fetchRemote,
  pullRemote,
  pushRemote,
  SYNC_COLLECTION,
  trustedUpdatedAt,
} from '@/lib/settingsSync'
import type { SyncedSettings } from '@/lib/settingsSync'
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

  /** PDS が付与した権限の形にする (authority を省いたものは DID に置き換え、引数を名前・値のアルファベット順に並べる) */
  const grantedLike = (scope: string, did = ME) => {
    const [head, q = ''] = scope.split('?')
    const params = q.split('&').filter(Boolean)
    if (!params.some((x) => x.startsWith('authority='))) params.push(`authority=${did}`)
    return `${head}?${params.sort().join('&')}`
  }
  const grantedAll = (did = ME) => ['atproto', 'transition:generic', ...SPACE_SCOPES.map((s) => grantedLike(s, did))].join(' ')

  it('付与された権限 (authority が DID に置き換わり、順序が正規化されたもの) を見分ける (#226)', () => {
    // 手元の PDS の granted の形 (collection はアルファベット順、manage は複数)
    expect(grantedLike(SPACE_SCOPES[0]!)).toMatch(
      new RegExp(`^space:${PERSONAL_SPACE_TYPE.replace(/\./g, '\\.')}\\?authority=did:plc:me&collection=`),
    )
    expect(hasSpaceScopes(grantedAll())).toBe(true)
    expect(hasSpaceScopes(grantedAll(), ME)).toBe(true)
    // 別のアカウントの DID に置き換わったもの (自分のスペースの権限ではない)
    expect(hasSpaceScopes(grantedAll('did:plc:other'), ME)).toBe(false)
    expect(hasSpaceScopes('atproto transition:generic transition:chat.bsky')).toBe(false)
    // 権限を求めたとおりの形 (authority を省いたまま) でもよい
    expect(hasSpaceScopes(SPACE_SCOPES.join(' '))).toBe(true)
  })

  it('コレクション・manage・skey・authority が足りなければ同意済みとしない (#226)', () => {
    const tokens = SPACE_SCOPES.map((s) => grantedLike(s))
    const without = (i: number, replace: (t: string) => string) => tokens.map((t, j) => (j === i ? replace(t) : t)).join(' ')
    // 自分だけのスペースのコレクションが 1 つ欠けた (あとでコレクションを足したときの古い同意)
    expect(hasSpaceScopes(without(0, (t) => t.replace('&collection=org.forza7.redocean.settings', '')))).toBe(false)
    // manage=delete が無い
    expect(hasSpaceScopes(without(0, (t) => t.replace('&manage=delete', '')))).toBe(false)
    // skey が違う
    expect(hasSpaceScopes(without(0, (t) => t.replace('skey=self', 'skey=other')))).toBe(false)
    // 招待されたスペースの権限 (authority=*) が自分のスペースだけになった
    const starIndex = SPACE_SCOPES.findIndex((s) => s.includes('authority=*'))
    expect(hasSpaceScopes(without(starIndex, (t) => t.replace('authority=*', `authority=${ME}`)))).toBe(false)
    // action=read が別の動作になった
    const readIndex = SPACE_SCOPES.findIndex((s) => s.includes('action=read'))
    expect(hasSpaceScopes(without(readIndex, (t) => t.replace('action=read', 'action=write')))).toBe(false)
    // 求めた側が action・skey を省略 (= すべて) しているのに、付与側が絞られている (レビューの指摘)
    const ownCircle = SPACE_SCOPES.findIndex((s) => s.startsWith(`space:${CIRCLE_SPACE_TYPE}?`) && !s.includes('authority=*'))
    expect(hasSpaceScopes(without(ownCircle, (t) => `${t}&action=read`))).toBe(false)
    expect(hasSpaceScopes(without(ownCircle, (t) => `${t}&skey=x`))).toBe(false)
    expect(hasSpaceScopes(without(ownCircle, (t) => `${t}&action=*`))).toBe(true)
    // 1 つ丸ごと無い
    expect(hasSpaceScopes(tokens.slice(1).join(' '))).toBe(false)
    // 付与が collection を省いた (すべてのコレクション) なら満たす
    expect(hasSpaceScopes(without(0, (t) => t.replace(/&collection=[^&]+/g, '')))).toBe(true)
    expect(hasSpaceScopes(`space:${PERSONAL_SPACE_TYPE}x space:${CIRCLE_SPACE_TYPE}x space:${GROUP_SPACE_TYPE}x`)).toBe(false)
    expect(hasSpaceScopes('space:%E0%A4%A')).toBe(false)
  })

  it('付与された権限 (古い判定の形) を見分ける', () => {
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
    expect((await fetchRemote(ME)).value).toMatchObject({ updatedAt: '2026-12-01T00:00:00Z' })
    spaceRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-02T00:00:00Z' }
    expect((await fetchRemote(ME)).value).toMatchObject({ updatedAt: '2026-12-02T00:00:00Z' })
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-03T00:00:00Z' }
    expect((await fetchRemote(ME)).value).toMatchObject({ updatedAt: '2026-12-03T00:00:00Z' })
  })

  it('スペースを読めなくても、公開のレコードは取り込み、理由は戻り値で返す (自動の同期のエラーには入れない。#226)', async () => {
    const { autoSyncError } = await import('@/lib/settingsSync')
    useSettingsStore().features.spaceSync = true
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-03T00:00:00Z' }
    spaceError = { status: 403, error: 'ScopeMissingError' }
    autoSyncError.value = null
    const result = await fetchRemote(ME)
    expect(result.value).toMatchObject({ updatedAt: '2026-12-03T00:00:00Z' })
    expect(result.spaceError).toBeInstanceOf(SpaceUnavailableError)
    expect(autoSyncError.value).toBe(null)
    // 手動の読み込みも、理由を結果として返す (公開の設定は取り込む)
    const pulled = await pullRemote(ME)
    expect(pulled.loaded).toBe(true)
    expect(pulled.spaceError).toBeInstanceOf(SpaceUnavailableError)
    expect(autoSyncError.value).toBe(null)
    // 読めるようになったら理由は消える
    spaceError = null
    expect((await fetchRemote(ME)).spaceError).toBe(null)
  })

  it('スペースのレコードを SDK が解釈できない (__proto__ など) ときは、公開のレコードを使い、上書きの保存で直せる (#226)', async () => {
    useSettingsStore().features.spaceSync = true
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-01T00:00:00Z' }
    spaceExists = true
    // XRPCError の InvalidResponse (status 2)
    spaceError = { status: 2 }
    const result = await fetchRemote(ME)
    expect(result.value).toMatchObject({ updatedAt: '2026-12-01T00:00:00Z' })
    expect(result.spaceError).toBeInstanceOf(SpaceSettingsUnreadableError)
    // 上書きの保存 (スペースの書き込みはできる)
    spaceError = null
    await pushRemote(ME)
    expect(spaceRecord).toMatchObject({ $type: SYNC_COLLECTION })
    expect((await fetchRemote(ME)).spaceError).toBe(null)
  })

  it('通信の失敗などで読めなかったときは、読めなかったこととして返す (公開の設定は取り込む)', async () => {
    useSettingsStore().features.spaceSync = true
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-01T00:00:00Z' }
    spaceError = { status: 500, error: 'InternalServerError' }
    const result = await fetchRemote(ME)
    expect(result.value).toMatchObject({ updatedAt: '2026-12-01T00:00:00Z' })
    expect(result.spaceError).toBeInstanceOf(SpaceSettingsReadError)
  })

  it('スペース側の updatedAt が未来すぎるときは信用せず、公開の更新を取り込む (#226)', async () => {
    useSettingsStore().features.spaceSync = true
    const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
    spaceRecord = { $type: SYNC_COLLECTION, updatedAt: future }
    publicRecord = { $type: SYNC_COLLECTION, updatedAt: '2026-12-01T00:00:00Z' }
    expect((await fetchRemote(ME)).value).toMatchObject({ updatedAt: '2026-12-01T00:00:00Z' })
    // 時計のずれ程度 (1 時間先) なら新しいほうとして使う
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    spaceRecord = { $type: SYNC_COLLECTION, updatedAt: soon }
    expect((await fetchRemote(ME)).value).toMatchObject({ updatedAt: soon })
  })

  it('trustedUpdatedAt: 読めない・未来すぎる日時はいちばん古いものとして扱う', () => {
    const now = Date.parse('2026-12-02T00:00:00Z')
    const v = (updatedAt: unknown) => ({ updatedAt }) as unknown as SyncedSettings
    expect(trustedUpdatedAt(v('2026-12-01T00:00:00Z'), now)).toBe(Date.parse('2026-12-01T00:00:00Z'))
    expect(trustedUpdatedAt(v('2026-12-02T23:00:00Z'), now)).toBe(Date.parse('2026-12-02T23:00:00Z'))
    expect(trustedUpdatedAt(v('2026-12-03T00:00:01Z'), now)).toBe(-Infinity)
    expect(trustedUpdatedAt(v('nope'), now)).toBe(-Infinity)
    expect(trustedUpdatedAt(v(42), now)).toBe(-Infinity)
    expect(trustedUpdatedAt(null, now)).toBe(-Infinity)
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
