import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'

interface Item {
  uri: string
}
const item = (uri: string): Item => ({ uri })

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useFeed', () => {
  it('カーソルで続きを読み込み、重複を除く', async () => {
    const pages: Record<string, FeedPage<Item>> = {
      first: { items: [item('a'), item('b')], cursor: 'c1' },
      c1: { items: [item('b'), item('c')], cursor: undefined },
    }
    const feed = useFeed<Item>(async (cursor) => pages[cursor ?? 'first'], { keyOf: (i) => i.uri })
    await feed.loadMore()
    await feed.loadMore()
    expect(feed.items.value.map((i) => i.uri)).toEqual(['a', 'b', 'c'])
    expect(feed.done.value).toBe(true)
  })

  it('読み込みに失敗しても終端扱いにせず、再試行できる', async () => {
    let fail = true
    const feed = useFeed<Item>(
      async () => {
        if (fail) throw new Error('network')
        return { items: [item('a')], cursor: 'next' }
      },
      { keyOf: (i) => i.uri },
    )
    await feed.loadMore()
    expect(feed.error.value).toBe('network')
    expect(feed.done.value).toBe(false)
    fail = false
    await feed.loadMore()
    expect(feed.error.value).toBeNull()
    expect(feed.items.value).toHaveLength(1)
  })

  it('保留中の新着より後から来た新着が上になる', async () => {
    let head: Item[] = [item('old')]
    const feed = useFeed<Item>(async () => ({ items: head, cursor: undefined }), { keyOf: (i) => i.uri })
    await feed.loadMore()

    // 読み進めている途中: 新着 a, b は保留
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1000)
    head = [item('b'), item('a'), item('old')]
    await feed.refresh()
    expect(feed.pending.value.map((i) => i.uri)).toEqual(['b', 'a'])

    // 先頭に戻ってから新着 c: c, b, a の順でまとめて表示される
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0)
    head = [item('c'), item('b'), item('a'), item('old')]
    await feed.refresh()
    expect(feed.items.value.map((i) => i.uri)).toEqual(['c', 'b', 'a', 'old'])
    expect(feed.pending.value).toEqual([])
  })

  it('holdNew がオンなら、画面上部にいても新着を保留する (読んでいた位置を保つ)', async () => {
    let head: Item[] = [item('old')]
    let hold = true
    const feed = useFeed<Item>(async () => ({ items: head }), { keyOf: (i) => i.uri, holdNew: () => hold })
    await feed.loadMore()
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0)
    head = [item('new'), item('old')]
    await feed.refresh()
    expect(feed.items.value.map((i) => i.uri)).toEqual(['old'])
    expect(feed.pending.value.map((i) => i.uri)).toEqual(['new'])
    // オフに戻すと、次の新着で保留分もまとめて表示する
    hold = false
    head = [item('newer'), item('new'), item('old')]
    await feed.refresh()
    expect(feed.items.value.map((i) => i.uri)).toEqual(['newer', 'new', 'old'])
  })

  it('remove は保留中の新着からも取り除く', async () => {
    let head: Item[] = [item('old')]
    const feed = useFeed<Item>(async () => ({ items: head }), { keyOf: (i) => i.uri })
    await feed.loadMore()
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1000)
    head = [item('new'), item('old')]
    await feed.refresh()
    feed.remove((i) => i.uri === 'new')
    expect(feed.pending.value).toEqual([])
  })

  it('列ごとにスクロールする画面では、その列の位置で新着を保留する', async () => {
    let head: Item[] = [item('old')]
    let atTop = false
    const scrollToTop = vi.fn()
    const feed = useFeed<Item>(async () => ({ items: head }), { keyOf: (i) => i.uri, isAtTop: () => atTop, scrollToTop })
    await feed.loadMore()
    // ウィンドウは先頭でも、列を読み進めていれば保留する
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0)
    head = [item('new'), item('old')]
    await feed.refresh()
    expect(feed.pending.value.map((i) => i.uri)).toEqual(['new'])
    feed.showPending()
    expect(feed.items.value.map((i) => i.uri)).toEqual(['new', 'old'])
    expect(scrollToTop).toHaveBeenCalled()
    atTop = true
    head = [item('newer'), item('new'), item('old')]
    await feed.refresh()
    expect(feed.items.value.map((i) => i.uri)).toEqual(['newer', 'new', 'old'])
  })
})
