import { ref, onActivated, onDeactivated, onBeforeUnmount } from 'vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { useCatchError } from '@/common/catchError'

/** フィードアイテムの重複判定キー (同じ投稿でもリポストは別アイテム) */
export function feedItemKey(item) {
  const reason = item.reason
  const by = reason?.by?.did ?? ''
  return `${item.post?.uri ?? item.uri ?? item.did}|${reason?.$type ?? ''}|${by}`
}

/**
 * カーソル方式の一覧取得 (無限スクロール + 定期的な新着取得) を扱う。
 * @param {(cursor?: string) => Promise<{items: any[], cursor?: string}>} fetchPage
 */
export function useFeed(fetchPage, { keyOf = feedItemKey, refreshInterval = 0 } = {}) {
  const items = ref([])
  const cursor = ref(undefined)
  const loading = ref(false)
  const done = ref(false)
  /** 読み込み済みだが、スクロール位置を保つためにまだ表示していない新着 */
  const pending = ref([])
  const seen = new Set()
  const { catchError } = useCatchError()
  let generation = 0

  async function loadMore() {
    if (loading.value || done.value) return
    loading.value = true
    const gen = generation
    try {
      const res = await fetchPage(cursor.value)
      if (gen !== generation) return
      for (const item of res.items) {
        const key = keyOf(item)
        if (!seen.has(key)) {
          seen.add(key)
          items.value.push(item)
        }
      }
      cursor.value = res.cursor
      done.value = !res.cursor || res.items.length === 0
    } catch (e) {
      done.value = true
      catchError(e)
    } finally {
      if (gen === generation) loading.value = false
    }
  }

  /**
   * 先頭ページを取得し、未表示の新着を先頭に追加する。
   * 読み進めている途中 (画面上部にいない) なら表示がずれないよう pending に保留する。
   */
  async function refresh() {
    if (loading.value) return
    const gen = generation
    try {
      const res = await fetchPage(undefined)
      if (gen !== generation) return
      const fresh = res.items.filter((item) => !seen.has(keyOf(item)))
      fresh.forEach((item) => seen.add(keyOf(item)))
      if (!fresh.length) return
      if (window.scrollY < 120) {
        items.value.unshift(...fresh)
      } else {
        pending.value = [...fresh, ...pending.value]
      }
    } catch {
      // 定期更新の失敗は通知しない (次回再試行)
    }
  }

  /** 保留中の新着を表示して先頭へスクロールする */
  function showPending() {
    if (pending.value.length) {
      items.value.unshift(...pending.value)
      pending.value = []
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function reset() {
    generation++
    items.value = []
    pending.value = []
    seen.clear()
    cursor.value = undefined
    done.value = false
    loading.value = false
    return loadMore()
  }

  function remove(predicate) {
    items.value = items.value.filter((item) => !predicate(item))
  }

  if (refreshInterval > 0) {
    const visibility = useDocumentVisibility()
    const { pause, resume } = useIntervalFn(
      () => {
        if (visibility.value === 'visible' && items.value.length) refresh()
      },
      refreshInterval,
    )
    onActivated(resume)
    onDeactivated(pause)
    onBeforeUnmount(pause)
  }

  return { items, pending, cursor, loading, done, loadMore, refresh, showPending, reset, remove }
}
