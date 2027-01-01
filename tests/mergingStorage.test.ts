import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { defaultColumns, sanitizeColumns } from '@/lib/deck'
import { createMergingStorage, merge3 } from '@/lib/mergingStorage'

const KEY = 'k'
const ME = 'did:plc:me'
const read = () => JSON.parse(localStorage.getItem(KEY)!)

/** 1 つのタブ: 開いたときに読み、変えるたびに全体を保存する */
function openTab() {
  const storage = createMergingStorage(localStorage)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const state: any = JSON.parse(storage.getItem(KEY) ?? '{}')
  return {
    state,
    save: (change: (s: typeof state) => void) => {
      change(state)
      storage.setItem(KEY, JSON.stringify(state))
    },
  }
}

describe('複数のタブの設定の保存 (#213)', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(
      KEY,
      JSON.stringify({
        handed: 'right',
        features: { chat: true, trends: true },
        mutedDomains: { [ME]: ['old.example', 'keep.example'] },
        softMutes: { [ME]: [{ did: 'did:plc:x', handle: 'x.test' }] },
        notes: { [ME]: { a: 'A', b: 'B' } },
      }),
    )
  })

  it('別々に足した・変えたものが、両方とも残る', () => {
    const a = openTab()
    const b = openTab()
    a.save((s) => s.mutedDomains[ME].push('a.example'))
    a.save((s) => (s.features.chat = false))
    b.save((s) => s.mutedDomains[ME].push('b.example'))
    b.save((s) => (s.features.trends = false))
    b.save((s) => (s.handed = 'left'))
    expect(read()).toMatchObject({ handed: 'left', features: { chat: false, trends: false } })
    expect(read().mutedDomains[ME]).toEqual(['old.example', 'keep.example', 'b.example', 'a.example'])
  })

  it('片方で消したものは、もう片方が保存しても生き返らない', () => {
    const a = openTab()
    const b = openTab()
    a.save((s) => {
      s.mutedDomains[ME].shift()
      delete s.notes[ME].a
      s.softMutes[ME] = []
    })
    b.save((s) => {
      s.mutedDomains[ME].push('b.example')
      s.notes[ME].c = 'C'
      s.softMutes[ME].push({ did: 'did:plc:y', handle: 'y.test' })
    })
    expect(read().mutedDomains[ME]).toEqual(['keep.example', 'b.example'])
    expect(read().notes[ME]).toEqual({ b: 'B', c: 'C' })
    expect(read().softMutes[ME]).toEqual([{ did: 'did:plc:y', handle: 'y.test' }])
  })

  it('最後の 1 件を消すとキーごと消える一覧でも、消したものは戻らず、足したものは残る', () => {
    // どちらのタブが先に保存しても同じ
    for (const removeFirst of [true, false]) {
      localStorage.setItem(KEY, JSON.stringify({ notes: { [ME]: { x: 'secret' } } }))
      const a = openTab()
      const b = openTab()
      const remove = () => a.save((s) => delete s.notes[ME])
      const add = () => b.save((s) => (s.notes[ME].y = 'new'))
      if (removeFirst) remove()
      add()
      if (!removeFirst) remove()
      expect(read().notes).toEqual({ [ME]: { y: 'new' } })
    }
    openTab().save((s) => delete s.notes[ME])
    expect(read().notes).toEqual({})
  })

  it('期限付きブロックの予定は、片方で消して片方で期限を変えても、欠けた形にならない', () => {
    const expiry = (until: string) => ({ until, handle: 'x.test', uri: 'at://did:plc:me/app.bsky.graph.block/1' })
    for (const removeFirst of [true, false]) {
      localStorage.setItem(KEY, JSON.stringify({ blockExpiry: { [ME]: { 'did:plc:x': expiry('u1') } } }))
      const a = openTab()
      const b = openTab()
      const remove = () => a.save((s) => delete s.blockExpiry[ME]['did:plc:x'])
      if (removeFirst) remove()
      b.save((s) => (s.blockExpiry[ME]['did:plc:x'] = expiry('u2')))
      if (!removeFirst) remove()
      expect(read().blockExpiry[ME]).toEqual({ 'did:plc:x': expiry('u2') })
    }
  })

  it('保存にまだない項目 (新しい機能など) の初期値で、ほかのタブの変更を消さない', () => {
    for (const raw of [null, JSON.stringify({ features: { old: true } })]) {
      if (raw) localStorage.setItem(KEY, raw)
      else localStorage.removeItem(KEY)
      const tabs = [0, 1].map(() => {
        const storage = createMergingStorage(localStorage)
        const state = { handed: 'right', features: { old: true, added: true } }
        storage.getItem(KEY)
        storage.loaded(state)
        return { state, save: () => storage.setItem(KEY, JSON.stringify(state)) }
      })
      tabs[0]!.state.features.added = false
      tabs[0]!.save()
      tabs[1]!.state.handed = 'left'
      tabs[1]!.save()
      expect(read()).toEqual({ handed: 'left', features: { old: true, added: false } })
    }
  })

  it('初期値も保存に残す (あとの版で初期値が変わっても、今の設定が変わらないように)', () => {
    localStorage.setItem(KEY, JSON.stringify({ features: { old: true } }))
    const storage = createMergingStorage(localStorage)
    storage.getItem(KEY)
    storage.loaded({ handed: 'right', features: { old: true, added: true } })
    storage.setItem(KEY, JSON.stringify({ handed: 'left', features: { old: true, added: true } }))
    expect(read()).toEqual({ handed: 'left', features: { old: true, added: true } })
  })

  it('2 つのタブで初めてデッキを開いても、初期の列は 1 組のまま', () => {
    const a = openTab()
    const b = openTab()
    a.save((s) => (s.deck = { [ME]: defaultColumns() }))
    b.save((s) => (s.deck = { [ME]: defaultColumns() }))
    expect(read().deck[ME]).toEqual(defaultColumns())
    expect(sanitizeColumns(read().deck[ME])).toEqual(defaultColumns())
  })

  it('投稿の言語は重ねず、変えたほうをそのまま採る', () => {
    localStorage.setItem(KEY, JSON.stringify({ accountPrefs: { [ME]: { postLangs: ['ja'] } } }))
    const a = openTab()
    const b = openTab()
    a.save((s) => (s.accountPrefs[ME].postLangs = ['ja', 'fr', 'de']))
    b.save((s) => (s.accountPrefs[ME].postLangs = ['ja', 'en']))
    expect(read().accountPrefs[ME].postLangs).toEqual(['ja', 'en'])
  })

  it('同じ所を変えたら、あとから変えたほうになる。続けて別の所を変えても、古い値には戻さない', () => {
    const a = openTab()
    const b = openTab()
    a.save((s) => (s.handed = 'left'))
    b.save((s) => (s.features.chat = false))
    expect(read().handed).toBe('left')
    a.save((s) => (s.notes[ME].a = 'A2'))
    b.save((s) => (s.notes[ME].a = 'B2'))
    a.save((s) => (s.features.trends = false))
    expect(read().notes[ME].a).toBe('B2')
  })

  it('新しい版のタブが足した項目を、古い版のタブが消さない', () => {
    const old = openTab()
    const next = openTab()
    next.save((s) => {
      s.future = { x: 1 }
      s.features.futureFeature = true
    })
    old.save((s) => (s.handed = 'left'))
    expect(read()).toMatchObject({ handed: 'left', future: { x: 1 }, features: { chat: true, futureFeature: true } })
  })

  it('保存が消えた・壊れたときは、このタブの内容を書く', () => {
    const a = openTab()
    for (const raw of [null, '{', '[]', 'null']) {
      if (raw === null) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, raw)
      a.save((s) => (s.handed = 'left'))
      expect(read()).toEqual(a.state)
    }
  })

  it('書けなかった変更は、次に書くときに保存される', () => {
    const backend = {
      getItem: (k: string) => localStorage.getItem(k),
      setItem: vi.fn((k: string, v: string) => localStorage.setItem(k, v)),
    }
    const storage = createMergingStorage(backend)
    const state = JSON.parse(storage.getItem(KEY)!)
    backend.setItem.mockImplementationOnce(() => {
      throw new DOMException('x', 'QuotaExceededError')
    })
    state.handed = 'left'
    expect(() => storage.setItem(KEY, JSON.stringify(state))).toThrow()
    state.features.chat = false
    storage.setItem(KEY, JSON.stringify(state))
    expect(read()).toMatchObject({ handed: 'left', features: { chat: false } })
  })

  it('キーの並びが違っても同じとみなし、__proto__ は写さない', () => {
    const theirs = { b: 2, a: 3 }
    expect(merge3({ a: 1, b: 2 }, { b: 2, a: 1 }, theirs)).toBe(theirs)
    const merged = merge3({}, { x: 1 }, JSON.parse('{"__proto__":{"bad":1},"y":2}')) as object
    expect(merged).toEqual({ x: 1, y: 2 })
    expect('bad' in merged).toBe(false)
  })

  it('設定のストアの保存で使われている', async () => {
    const key = 'redocean-settings'
    localStorage.removeItem(KEY)
    const { default: persistedstate } = await import('pinia-plugin-persistedstate')
    const { useSettingsStore } = await import('@/stores/settings')
    const pinia = createPinia().use(persistedstate)
    createApp({}).use(pinia)
    const settings = useSettingsStore(pinia)
    settings.mutedDomains[ME] = ['a.example']
    await nextTick()
    // ほかのタブの保存
    const other = JSON.parse(localStorage.getItem(key)!)
    other.mutedDomains[ME].push('other.example')
    localStorage.setItem(key, JSON.stringify(other))
    settings.mutedDomains[ME]!.push('b.example')
    await nextTick()
    expect(JSON.parse(localStorage.getItem(key)!).mutedDomains[ME]).toEqual(['a.example', 'b.example', 'other.example'])
  })

  it('設定のストアを初めて 2 つのタブで開いても、初期値でほかのタブの変更を消さない', async () => {
    const key = 'redocean-settings'
    localStorage.clear()
    const { default: persistedstate } = await import('pinia-plugin-persistedstate')
    // タブごとに保存先も別になるように、モジュールを読み直す
    const open = async () => {
      vi.resetModules()
      const { createPinia: create } = await import('pinia')
      const { useSettingsStore } = await import('@/stores/settings')
      const pinia = create().use(persistedstate)
      createApp({}).use(pinia)
      return useSettingsStore(pinia)
    }
    const a = await open()
    const b = await open()
    a.features.chat = false
    await nextTick()
    b.handed = b.handed === 'left' ? 'right' : 'left'
    await nextTick()
    const saved = JSON.parse(localStorage.getItem(key)!)
    expect(saved.features.chat).toBe(false)
    expect(saved.handed).toBe(b.handed)
  })
})
