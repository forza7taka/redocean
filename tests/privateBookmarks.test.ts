import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isReactive } from 'vue'
import type { Agent } from '@atproto/api'

// 非公開のブックマークのフォルダとメモ (#219): 偽の Agent。自分だけのスペースのレコードをコレクションごとに持つ
const ME = 'did:plc:alice'
const FOLDER = 'org.forza7.redocean.bookmarkFolder'
const INFO = 'org.forza7.redocean.bookmark'
const POST_A = 'at://did:plc:bob/app.bsky.feed.post/3kaaa'
const POST_B = 'at://did:plc:bob/app.bsky.feed.post/3kbbb'

type Call = { api: string; params: Record<string, unknown> }
let calls: Call[] = []
/** コレクション → rkey → レコード */
let server: Record<string, Record<string, unknown>> = {}
let spaceError: { status: number; error: string } | null = null
/** 書き込みを失敗させる rkey */
let failPutFor: Set<string> = new Set()
let bookmarkError: Error | null = null
let currentAgent: Agent | null = null
const xrpcError = (status: number, error: string) => Object.assign(new Error(error), { status, error })

function fakeAgent(did = ME): Agent {
  const guard = () => {
    if (spaceError) throw xrpcError(spaceError.status, spaceError.error)
  }
  const space = {
    getSpace: async (params: Record<string, unknown>) => {
      calls.push({ api: 'getSpace', params })
      guard()
      return { data: { space: params.space } }
    },
    createSpace: async (params: Record<string, unknown>) => {
      calls.push({ api: 'createSpace', params })
      return { data: {} }
    },
    listRecords: async (params: Record<string, unknown>) => {
      calls.push({ api: 'listRecords', params })
      guard()
      const col = server[String(params.collection)] ?? {}
      return { data: { records: Object.entries(col).map(([rkey, value]) => ({ rkey, value })) } }
    },
    // 保存の前の読み直し (calls には記録しない)
    getRecord: async (params: Record<string, unknown>) => {
      guard()
      const v = server[String(params.collection)]?.[String(params.rkey)]
      if (v === undefined) throw xrpcError(400, 'RecordNotFound')
      return { data: { value: v } }
    },
    putRecord: async (params: Record<string, unknown>) => {
      calls.push({ api: 'putRecord', params })
      guard()
      if (failPutFor.has(String(params.rkey))) throw xrpcError(500, 'InternalServerError')
      ;(server[String(params.collection)] ??= {})[String(params.rkey)] = params.record
      return { data: {} }
    },
    deleteRecord: async (params: Record<string, unknown>) => {
      calls.push({ api: 'deleteRecord', params })
      guard()
      delete server[String(params.collection)]?.[String(params.rkey)]
      return { data: {} }
    },
  }
  const bookmark = {
    deleteBookmark: async (params: Record<string, unknown>) => {
      calls.push({ api: 'deleteBookmark', params })
      if (bookmarkError) throw bookmarkError
      return { data: {} }
    },
    createBookmark: async (params: Record<string, unknown>) => {
      calls.push({ api: 'createBookmark', params })
      return { data: {} }
    },
  }
  return { did, com: { atproto: { space } }, app: { bsky: { bookmark } } } as unknown as Agent
}

vi.mock('@/lib/agent', () => ({
  hasAgent: () => currentAgent !== null,
  useAgent: () => {
    if (!currentAgent) throw new Error('no agent')
    return currentAgent
  },
}))

const lib = await import('@/lib/privateBookmarks')
const { joinedRkey } = await import('@/lib/spaceShare')
const { toggleBookmark } = await import('@/lib/actions')
const { SpaceUnavailableError } = await import('@/lib/space')

const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  calls = []
  server = {}
  spaceError = null
  failPutFor = new Set()
  bookmarkError = null
  currentAgent = fakeAgent()
  lib.resetPrivateBookmarks()
  localStorage.clear()
})

describe('rkey の決まり方', () => {
  it('同じ投稿なら同じ rkey、違う投稿なら違う rkey。record-key の文字だけで 32 文字', async () => {
    const a1 = await lib.bookmarkInfoRkey(POST_A)
    const a2 = await lib.bookmarkInfoRkey(POST_A)
    const b = await lib.bookmarkInfoRkey(POST_B)
    expect(a1).toBe(a2)
    expect(a1).not.toBe(b)
    expect(a1).toMatch(/^[a-z2-7]{32}$/)
    expect(lib.isRecordKey(a1)).toBe(true)
  })

  it('spaceShare の joinedRkey と同じ方式', async () => {
    expect(await lib.bookmarkInfoRkey(POST_A)).toBe(await joinedRkey(POST_A))
  })

  it('フォルダの rkey はランダムで、record-key の文字だけ', () => {
    const a = lib.newFolderRkey()
    expect(a).toMatch(/^[a-z2-7]{16}$/)
    expect(lib.newFolderRkey()).not.toBe(a)
  })
})

describe('検証', () => {
  it('フォルダ: 名前の無いもの・不正な rkey・絞り込みの値と重なる rkey は捨てる。長い名前は切る', () => {
    expect(lib.parseFolder('abc', { name: '旅行', createdAt: '2026-12-01T00:00:00.000Z' })).toEqual({
      rkey: 'abc',
      name: '旅行',
      createdAt: '2026-12-01T00:00:00.000Z',
    })
    expect(lib.parseFolder('abc', { name: '   ' })).toBeNull()
    expect(lib.parseFolder('abc', { name: 42 })).toBeNull()
    expect(lib.parseFolder('abc', null)).toBeNull()
    expect(lib.parseFolder('a/b', { name: 'x' })).toBeNull()
    expect(lib.parseFolder('..', { name: 'x' })).toBeNull()
    expect(lib.parseFolder('all', { name: 'x' })).toBeNull()
    expect(lib.parseFolder('none', { name: 'x' })).toBeNull()
    const long = lib.parseFolder('abc', { name: 'あ'.repeat(80), createdAt: 'not a date' })
    expect([...long!.name].length).toBe(lib.MAX_FOLDER_NAME)
    expect(long!.createdAt).toBe(new Date(0).toISOString())
    // 改行はフォルダ名に入れない
    expect(lib.parseFolder('abc', { name: 'a\nb' })!.name).toBe('a b')
  })

  it('付加情報: rkey が subject から求めたものと違えば捨てる (別の投稿に付けない)', async () => {
    const rkeyA = await lib.bookmarkInfoRkey(POST_A)
    const value = { subject: POST_A, note: 'メモ', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z' }
    expect(lib.parseBookmarkInfo(rkeyA, value, rkeyA, new Set())).toMatchObject({ subject: POST_A, note: 'メモ' })
    const rkeyB = await lib.bookmarkInfoRkey(POST_B)
    expect(lib.parseBookmarkInfo(rkeyB, value, rkeyA, new Set())).toBeNull()
  })

  it('付加情報: 投稿でない URI・型の違う値は無視し、メモは上限で切る。無いフォルダは外す', async () => {
    const r = await lib.bookmarkInfoRkey(POST_A)
    expect(lib.parseBookmarkInfo(r, { subject: 'https://example.com' }, r, new Set())).toBeNull()
    expect(lib.parseBookmarkInfo(r, { subject: 'at://did:plc:bob/app.bsky.feed.like/3k' }, r, new Set())).toBeNull()
    expect(lib.parseBookmarkInfo(r, { subject: 'javascript:alert(1)' }, r, new Set())).toBeNull()
    const info = lib.parseBookmarkInfo(r, { subject: POST_A, note: 'x'.repeat(5000), folder: 'gone', createdAt: 5 }, r, new Set(['f1']))!
    expect([...info.note!].length).toBe(lib.MAX_BOOKMARK_NOTE)
    expect(info.folder).toBeUndefined()
    expect(info.createdAt).toBe(new Date(0).toISOString())
    const withFolder = lib.parseBookmarkInfo(r, { subject: POST_A, folder: 'f1', note: 7 }, r, new Set(['f1']))!
    expect(withFolder.folder).toBe('f1')
    expect(withFolder.note).toBeUndefined()
  })

  it('メモに HTML を含んでも、そのままの文字列として持つ (表示はテキスト)', async () => {
    const r = await lib.bookmarkInfoRkey(POST_A)
    const info = lib.parseBookmarkInfo(r, { subject: POST_A, note: '<img src=x onerror=alert(1)>' }, r, new Set())!
    expect(info.note).toBe('<img src=x onerror=alert(1)>')
  })

  it('読み込み: 不正なレコードは捨て、正しいものだけ使う', async () => {
    const rA = await lib.bookmarkInfoRkey(POST_A)
    server[FOLDER] = { f1: { name: '旅行', createdAt: '2026-12-01T00:00:00.000Z' }, bad: { name: '' } }
    server[INFO] = {
      [rA]: { subject: POST_A, folder: 'f1', note: 'あとで読む', createdAt: '2026-12-01T00:00:00.000Z' },
      // 別の投稿の rkey に置かれたもの
      wrongkey: { subject: POST_B, note: 'x' },
      junk: 'string',
    }
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const st = lib.privateBookmarkState(ME)
    expect(st.loaded).toBe(true)
    expect(st.folders.map((f) => f.rkey)).toEqual(['f1'])
    expect(Object.keys(st.infos)).toEqual([POST_A])
    expect(lib.folderOf(st, POST_A)?.name).toBe('旅行')
    expect(lib.matchesFolder(st, POST_A, 'f1')).toBe(true)
    expect(lib.matchesFolder(st, POST_B, 'none')).toBe(true)
    expect(lib.matchesFolder(st, POST_B, 'f1')).toBe(false)
    expect(lib.matchesFolder(st, POST_B, 'all')).toBe(true)
  })
})

describe('保存', () => {
  it('付加情報は subject・folder・note・日時を持ち、rkey は投稿から決まる。空にすると消す', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const folder = await lib.createFolder(currentAgent!, ME, '  仕事  ')
    expect(folder.name).toBe('仕事')
    expect(server[FOLDER]![folder.rkey]).toMatchObject({ $type: FOLDER, name: '仕事' })

    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { folder: folder.rkey, note: ' メモ ' })
    const rA = await lib.bookmarkInfoRkey(POST_A)
    const rec = server[INFO]![rA] as Record<string, unknown>
    expect(rec).toMatchObject({ $type: INFO, subject: POST_A, folder: folder.rkey, note: 'メモ' })
    expect(typeof rec.createdAt).toBe('string')
    expect(typeof rec.updatedAt).toBe('string')

    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { folder: null, note: '' })
    expect(server[INFO]![rA]).toBeUndefined()
    expect(lib.privateBookmarkState(ME).infos[POST_A]).toBeUndefined()
  })

  it('無いフォルダは付けない・投稿でない URI は保存しない', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { folder: 'nothere', note: 'a' })
    expect(lib.privateBookmarkState(ME).infos[POST_A]).toMatchObject({ note: 'a' })
    expect(lib.privateBookmarkState(ME).infos[POST_A]!.folder).toBeUndefined()
    await expect(lib.saveBookmarkInfo(currentAgent!, ME, 'https://example.com', { note: 'x' })).rejects.toThrow()
  })

  it('二重押し・続けての保存は順に行い、最後の値が残る (別の投稿に付かない)', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    await Promise.all([
      lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: '1' }),
      lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: '2' }),
      lib.saveBookmarkInfo(currentAgent!, ME, POST_B, { note: 'B' }),
    ])
    const st = lib.privateBookmarkState(ME)
    expect(st.infos[POST_A]!.note).toBe('2')
    expect(st.infos[POST_B]!.note).toBe('B')
    expect((server[INFO]![await lib.bookmarkInfoRkey(POST_A)] as { note: string }).note).toBe('2')
    expect((server[INFO]![await lib.bookmarkInfoRkey(POST_B)] as { subject: string }).subject).toBe(POST_B)
  })

  it('読み込み中に保存しても、遅れて届いた読み込みの結果で上書きされない', async () => {
    const rA = await lib.bookmarkInfoRkey(POST_A)
    server[INFO] = { [rA]: { subject: POST_A, note: '古い' } }
    const loading = lib.loadPrivateBookmarks(currentAgent!, ME)
    const saving = lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: '新しい' })
    await Promise.all([loading, saving])
    expect(lib.privateBookmarkState(ME).infos[POST_A]!.note).toBe('新しい')
  })

  it('別のタブ・端末で変えたメモを、フォルダだけ変えて保存しても消さない (保存の前に読み直す)', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const folder = await lib.createFolder(currentAgent!, ME, '旅行')
    const rA = await lib.bookmarkInfoRkey(POST_A)
    // 別のタブがメモを書いた (この画面のメモリは知らない)
    server[INFO] = { ...(server[INFO] ?? {}), [rA]: { subject: POST_A, note: '別のタブのメモ', createdAt: 'c', updatedAt: 'u' } }
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { folder: folder.rkey })
    expect(server[INFO]![rA]).toMatchObject({ folder: folder.rkey, note: '別のタブのメモ' })
  })

  it('メモだけ直しても、他の端末で作った (この画面の知らない) フォルダの割り当ては残す', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const rA = await lib.bookmarkInfoRkey(POST_A)
    server[INFO] = {
      ...(server[INFO] ?? {}),
      [rA]: { subject: POST_A, folder: 'otherdevice1', note: '古い', createdAt: 'c', updatedAt: 'u' },
    }
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: '新しい' })
    expect(server[INFO]![rA]).toMatchObject({ folder: 'otherdevice1', note: '新しい' })
  })

  it('応答が失われて失敗に見えたフォルダの作成を、同じ名前でやり直しても 1 つになる', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const space = (
      currentAgent as unknown as { com: { atproto: { space: { putRecord: (p: Record<string, unknown>) => Promise<unknown> } } } }
    ).com.atproto.space
    const original = space.putRecord
    // 1 回目: サーバーには書けたが、応答が失われた
    space.putRecord = async (p) => {
      await original(p)
      space.putRecord = original
      throw xrpcError(500, 'InternalServerError')
    }
    await expect(lib.createFolder(currentAgent!, ME, '仕事')).rejects.toThrow()
    await lib.createFolder(currentAgent!, ME, '仕事')
    expect(Object.keys(server[FOLDER] ?? {})).toHaveLength(1)
    expect(lib.privateBookmarkState(ME).folders).toHaveLength(1)
  })

  it('フォルダの数には上限がある', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const st = lib.privateBookmarkState(ME)
    st.folders = Array.from({ length: lib.MAX_FOLDERS }, (_, i) => ({ rkey: `f${i}`, name: `f${i}`, createdAt: '' }))
    await expect(lib.createFolder(currentAgent!, ME, 'もう 1 つ')).rejects.toBeInstanceOf(lib.FolderLimitError)
  })

  it('名前の変更は名前だけ変え、作った日時を残す', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const f = await lib.createFolder(currentAgent!, ME, 'a')
    await lib.renameFolder(currentAgent!, ME, f.rkey, 'b')
    expect(server[FOLDER]![f.rkey]).toMatchObject({ name: 'b', createdAt: f.createdAt })
    expect(lib.privateBookmarkState(ME).folders[0]!.name).toBe('b')
  })

  it('ブラウザ (localStorage) には保存しない', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: '秘密のメモ' })
    expect(JSON.stringify({ ...localStorage })).not.toContain('秘密のメモ')
  })
})

describe('フォルダの削除', () => {
  it('フォルダを消すと、付加情報の folder が外れる。メモは残り、メモも無いものは消える。ブックマークは消さない', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const f = await lib.createFolder(currentAgent!, ME, '旅行')
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { folder: f.rkey, note: 'メモ' })
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_B, { folder: f.rkey })
    const { failed } = await lib.deleteFolder(currentAgent!, ME, f.rkey)
    expect(failed).toBe(0)
    expect(server[FOLDER]![f.rkey]).toBeUndefined()
    const rA = await lib.bookmarkInfoRkey(POST_A)
    const rB = await lib.bookmarkInfoRkey(POST_B)
    expect(server[INFO]![rA]).toMatchObject({ subject: POST_A, note: 'メモ' })
    expect((server[INFO]![rA] as Record<string, unknown>).folder).toBeUndefined()
    expect(server[INFO]![rB]).toBeUndefined()
    const st = lib.privateBookmarkState(ME)
    expect(st.folders).toEqual([])
    expect(st.infos[POST_A]!.folder).toBeUndefined()
    expect(calls.some((c) => c.api === 'deleteBookmark')).toBe(false)
  })

  it('外すのに失敗した付加情報があっても、フォルダは消え、画面ではフォルダなしになる', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    const f = await lib.createFolder(currentAgent!, ME, '旅行')
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { folder: f.rkey, note: 'メモ' })
    failPutFor.add(await lib.bookmarkInfoRkey(POST_A))
    const { failed } = await lib.deleteFolder(currentAgent!, ME, f.rkey)
    expect(failed).toBe(1)
    const st = lib.privateBookmarkState(ME)
    expect(lib.folderOf(st, POST_A)).toBeNull()
    expect(lib.matchesFolder(st, POST_A, 'none')).toBe(true)
    // 読み直しても、無いフォルダは外れる
    failPutFor.clear()
    await lib.loadPrivateBookmarks(currentAgent!, ME, true)
    expect(lib.privateBookmarkState(ME).infos[POST_A]!.folder).toBeUndefined()
  })
})

describe('公式のブックマークを外したとき', () => {
  const post = () => ({ uri: POST_A, cid: 'bafy', viewer: { bookmarked: true } }) as unknown as Parameters<typeof toggleBookmark>[0]

  it('付加情報も消す', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: 'メモ' })
    const p = post()
    await toggleBookmark(p, { forgetPrivate: true })
    await flush()
    await flush()
    expect(p.viewer!.bookmarked).toBe(false)
    expect(server[INFO]![await lib.bookmarkInfoRkey(POST_A)]).toBeUndefined()
    expect(lib.privateBookmarkState(ME).infos[POST_A]).toBeUndefined()
  })

  it('機能がオフなら付加情報に触れない', async () => {
    await toggleBookmark(post(), { forgetPrivate: false })
    await flush()
    expect(calls.some((c) => c.api === 'deleteRecord')).toBe(false)
  })

  it('付加情報を消すのに失敗しても、公式の操作は成功する', async () => {
    spaceError = { status: 501, error: 'MethodNotImplemented' }
    const p = post()
    await expect(toggleBookmark(p, { forgetPrivate: true })).resolves.toBeUndefined()
    await flush()
    expect(p.viewer!.bookmarked).toBe(false)
    await expect(lib.forgetBookmarkInfo(currentAgent!, ME, POST_A)).resolves.toBeUndefined()
  })

  it('公式の操作が失敗したときは付加情報を消さない', async () => {
    bookmarkError = new Error('network')
    await expect(toggleBookmark(post(), { forgetPrivate: true })).rejects.toThrow('network')
    await flush()
    expect(calls.some((c) => c.api === 'deleteRecord')).toBe(false)
  })
})

describe('状態', () => {
  it('画面に変化が伝わる (reactive) 状態を返す', () => {
    expect(isReactive(lib.privateBookmarkState(ME))).toBe(true)
    expect(isReactive(lib.privateBookmarkState(ME))).toBe(true)
  })
})

describe('使えないとき', () => {
  it('理由 (SpaceUnavailableError) を状態に残し、公式のブックマークの絞り込みは「すべて」のまま全部通す', async () => {
    spaceError = { status: 403, error: 'ScopeMissingError' }
    await expect(lib.loadPrivateBookmarks(currentAgent!, ME)).rejects.toBeInstanceOf(SpaceUnavailableError)
    const st = lib.privateBookmarkState(ME)
    expect(st.loaded).toBe(false)
    expect(st.loading).toBe(false)
    expect((st.error as InstanceType<typeof SpaceUnavailableError>).reason).toBe('scope')
    expect(lib.matchesFolder(st, POST_A, 'all')).toBe(true)
    expect(lib.folderOf(st, POST_A)).toBeNull()
  })

  it('使えるようになったら読み直せる', async () => {
    spaceError = { status: 501, error: 'MethodNotImplemented' }
    await expect(lib.loadPrivateBookmarks(currentAgent!, ME)).rejects.toThrow()
    spaceError = null
    await lib.loadPrivateBookmarks(currentAgent!, ME, true)
    const st = lib.privateBookmarkState(ME)
    expect(st.loaded).toBe(true)
    expect(st.error).toBeNull()
  })

  it('アカウントごとに分かれる', async () => {
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: 'alice' })
    expect(lib.privateBookmarkState('did:plc:other').infos[POST_A]).toBeUndefined()
  })
})

describe('文字の数え方 (#226)', () => {
  it('フォルダ名・メモは見た目の文字 (書記素) で数え、絵文字の途中で切らない', () => {
    const family = '👨‍👩‍👧‍👦'
    // 書記素で 50 文字なら、コードポイントでは 50 を超えても切らない (以前はコードポイントで切っていた)
    const name = family.repeat(lib.MAX_FOLDER_NAME)
    expect(lib.normalizeFolderName(name)).toBe(name)
    expect(lib.folderNameLength(name)).toBe(lib.MAX_FOLDER_NAME)
    // 超えた分は書記素の境目で切る
    const cut = lib.normalizeFolderName(family.repeat(lib.MAX_FOLDER_NAME + 3))
    expect(cut).toBe(name)
    // 改行は空白にしてから数える
    expect(lib.folderNameLength(' a\nb ')).toBe(3)
    const note = 'が'.normalize('NFD').repeat(lib.MAX_BOOKMARK_NOTE + 1)
    expect(lib.bookmarkNoteLength(note)).toBe(lib.MAX_BOOKMARK_NOTE + 1)
    expect(lib.normalizeBookmarkNote(note)).toBe('が'.normalize('NFD').repeat(lib.MAX_BOOKMARK_NOTE))
  })

  it('取り込み: 以前の上限 (コードポイント) に収まっていた名前・メモは削らない', async () => {
    const oldMax = 'あ😀'.repeat(lib.MAX_FOLDER_NAME / 2)
    expect([...oldMax].length).toBe(lib.MAX_FOLDER_NAME)
    expect(lib.parseFolder('abc', { name: oldMax, createdAt: '2026-12-01T00:00:00Z' })?.name).toBe(oldMax)
    const oldNote = '😀'.repeat(lib.MAX_BOOKMARK_NOTE)
    const rkey = await lib.bookmarkInfoRkey(POST_A)
    expect(lib.parseBookmarkInfo(rkey, { subject: POST_A, note: oldNote }, rkey, new Set())?.note).toBe(oldNote)
  })

  it('結合文字を大量に重ねた名前も、大きくなりすぎない', () => {
    const zalgo = 'a' + '́'.repeat(100_000)
    expect(lib.normalizeFolderName(zalgo).length).toBeLessThanOrEqual(lib.MAX_FOLDER_NAME * 10)
  })
})

describe('ログアウト (#226)', () => {
  it('ログアウトしたアカウントの状態をメモリから消す (他のアカウントは残す)', async () => {
    const { runLogoutHooks } = await import('@/lib/logoutHooks')
    await lib.loadPrivateBookmarks(currentAgent!, ME)
    await lib.saveBookmarkInfo(currentAgent!, ME, POST_A, { note: 'alice' })
    lib.privateBookmarkState('did:plc:other')
    expect(lib.privateBookmarkAccounts().sort()).toEqual(['did:plc:alice', 'did:plc:other'])
    runLogoutHooks(ME)
    expect(lib.privateBookmarkAccounts()).toEqual(['did:plc:other'])
    // 次に開いたときは空から読み直す
    expect(lib.privateBookmarkState(ME).loaded).toBe(false)
    expect(lib.privateBookmarkState(ME).infos).toEqual({})
  })
})
