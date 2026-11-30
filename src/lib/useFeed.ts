import { ref, watch, onActivated, onDeactivated, onBeforeUnmount } from 'vue'
import type { Ref } from 'vue'
import { useDocumentVisibility, useIntervalFn, useTimeoutFn } from '@vueuse/core'
import { lastPosted, POSTED_RETRY_DELAY, shouldRefreshOnResume } from './feedSignals'

export interface FeedPage<T> {
  items: T[]
  cursor?: string
}

export type FetchPage<T> = (cursor?: string) => Promise<FeedPage<T>>

interface FeedKeyable {
  post?: { uri: string }
  uri?: string
  did?: string
  reason?: { $type?: string; by?: { did: string } }
}

/** フィードアイテムの重複判定キー (同じ投稿でもリポストは別アイテム) */
export function feedItemKey(item: FeedKeyable): string {
  const reason = item.reason
  const by = reason?.by?.did ?? ''
  return `${item.post?.uri ?? item.uri ?? item.did}|${reason?.$type ?? ''}|${by}`
}

export interface UseFeedOptions<T> {
  keyOf?: (item: T) => string
  /** 定期的に新着を確認する間隔 (ミリ秒)。0 なら確認しない */
  refreshInterval?: number
  /** true を返す間は、画面上部にいても新着を自動で差し込まず pending に保留する (読んでいた位置を保つ) */
  holdNew?: () => boolean
  /** 一覧の先頭付近を見ているか (既定はウィンドウのスクロール位置。列ごとにスクロールする画面で差し替える) */
  isAtTop?: () => boolean
  /** 一覧の先頭へスクロールする (既定はウィンドウ) */
  scrollToTop?: () => void
}

/**
 * カーソル方式の一覧取得 (無限スクロール + 定期的な新着取得) を扱う。
 */
export function useFeed<T>(fetchPage: FetchPage<T>, { keyOf, refreshInterval = 0, holdNew, isAtTop, scrollToTop }: UseFeedOptions<T> = {}) {
  const keyFn = keyOf ?? ((item: T) => feedItemKey(item as FeedKeyable))
  const items = ref([]) as Ref<T[]>
  /** 読み込み済みだが、スクロール位置を保つためにまだ表示していない新着 */
  const pending = ref([]) as Ref<T[]>
  const cursor = ref<string | undefined>(undefined)
  const loading = ref(false)
  const done = ref(false)
  /** 直近の読み込みが失敗した (再試行できる) */
  const error = ref<string | null>(null)
  const seen = new Set<string>()
  let generation = 0
  /** 最後に新着を読み直した時刻 (#212) */
  let lastRefreshAt = Date.now()

  async function loadMore() {
    if (loading.value || done.value) return
    loading.value = true
    error.value = null
    const gen = generation
    try {
      const res = await fetchPage(cursor.value)
      if (gen !== generation) return
      for (const item of res.items) {
        const key = keyFn(item)
        if (!seen.has(key)) {
          seen.add(key)
          items.value.push(item)
        }
      }
      cursor.value = res.cursor
      done.value = !res.cursor || res.items.length === 0
    } catch (e) {
      // 一時的な失敗で以降の読み込みが止まらないよう done にはしない
      if (gen === generation) error.value = e instanceof Error ? e.message : String(e)
    } finally {
      if (gen === generation) loading.value = false
    }
  }

  /**
   * 先頭ページを取得し、未表示の新着を先頭に追加する。
   * 読み進めている途中 (画面上部にいない) なら表示がずれないよう pending に保留する。
   */
  let refreshing = false
  async function refresh() {
    // 読み込み中・読み直し中は重ねない (定期更新・戻ったとき・投稿後の再読み込みが重なることがある)
    if (loading.value || refreshing) return
    refreshing = true
    const gen = generation
    try {
      const res = await fetchPage(undefined)
      if (gen !== generation) return
      // 成功したときだけ「読み直した」とする (失敗したら戻ったときにまた試す)
      lastRefreshAt = Date.now()
      const fresh = res.items.filter((item) => !seen.has(keyFn(item)))
      fresh.forEach((item) => seen.add(keyFn(item)))
      if (!fresh.length) return
      if (!holdNew?.() && (isAtTop ? isAtTop() : window.scrollY < 120)) {
        // 保留中の新着より新しいものが上に来るよう、まとめて先頭に追加する
        items.value.unshift(...fresh, ...pending.value)
        pending.value = []
      } else {
        pending.value = [...fresh, ...pending.value]
      }
    } catch {
      // 定期更新の失敗は通知しない (次回再試行)
    } finally {
      refreshing = false
    }
  }

  /** 保留中の新着を表示して先頭へスクロールする */
  function showPending() {
    if (pending.value.length) {
      items.value.unshift(...pending.value)
      pending.value = []
    }
    if (scrollToTop) scrollToTop()
    else window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function reset() {
    generation++
    items.value = []
    pending.value = []
    seen.clear()
    cursor.value = undefined
    done.value = false
    loading.value = false
    error.value = null
    return loadMore()
  }

  function remove(predicate: (item: T) => boolean) {
    items.value = items.value.filter((item) => !predicate(item))
    pending.value = pending.value.filter((item) => !predicate(item))
  }

  if (refreshInterval > 0) {
    const visibility = useDocumentVisibility()
    const { pause, resume } = useIntervalFn(() => {
      if (visibility.value === 'visible' && items.value.length) refresh()
    }, refreshInterval)
    // #212 戻ったとき (この画面に戻る・タブやアプリが前に出る) は、次の定期更新を待たずに読み直す。
    // 自分が投稿したあとは、AppView に反映されるまで少し待ってもう一度読み直す
    let active = true
    const retry = useTimeoutFn(() => refresh(), POSTED_RETRY_DELAY, { immediate: false })
    function refreshOnResume() {
      if (!active || visibility.value !== 'visible') return
      const now = Date.now()
      const postedSince = lastPosted() > lastRefreshAt
      // 空のフィードは、自分が投稿したあとだけ読み直す (はじめての投稿が出るように)
      if (!items.value.length && !postedSince) return
      if (!shouldRefreshOnResume(lastRefreshAt, now)) return
      refresh()
      if (postedSince) retry.start()
    }
    watch(visibility, (v) => {
      if (v === 'visible') refreshOnResume()
    })
    onActivated(() => {
      active = true
      resume()
      refreshOnResume()
    })
    onDeactivated(() => {
      active = false
      pause()
      retry.stop()
    })
    onBeforeUnmount(() => {
      active = false
      pause()
      retry.stop()
    })
  }

  return { items, pending, cursor, loading, done, error, loadMore, refresh, showPending, reset, remove }
}
