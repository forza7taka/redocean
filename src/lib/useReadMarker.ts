import { computed, nextTick, onActivated, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { useEventListener, useThrottleFn } from '@vueuse/core'
import { advanceMarker, dividerIndex, overlaps, passedRange, unreadCount } from '@/lib/readMarker'
import type { ReadMarker, SeenRange } from '@/lib/readMarker'
import { feedItemKey } from '@/lib/useFeed'
import { useReadMarkersStore } from '@/stores/readMarkers'
import type { FeedViewPost } from '@/types'

/** 投稿の要素に付ける属性 (feedItemKey を入れる) */
export const FEED_KEY_ATTR = 'data-feed-key'

/**
 * フィードの既読位置を覚え、「ここまで読みました」の位置を返す (TODO #64)。
 * - 区切りは、表示を始めたとき (と新着を表示したとき) の既読位置に置き、読んでいる間は動かさない。
 * - 保存する既読位置は、スクロールで実際に画面に入った投稿から進める (advanceMarker)。
 */
export function useReadMarker(options: {
  /** 既読位置のキー (null なら使わない) */
  id: () => string | null
  items: () => readonly FeedViewPost[]
  root: Ref<HTMLElement | null>
}) {
  const store = useReadMarkersStore()
  const enabled = computed(() => options.id() !== null)
  /** 区切りを置く既読位置 (表示を始めたときの値) */
  const shown = ref<ReadMarker | null>(null)
  /** この画面で見た投稿 */
  const seen = new Set<string>()
  let prevRange: SeenRange | null = null
  let jumped = false

  function resetShown() {
    const id = options.id()
    shown.value = id ? store.get(id) : null
  }
  watch(options.id, resetShown, { immediate: true })

  const dividerAt = computed(() => (enabled.value ? dividerIndex(options.items(), shown.value) : -1))
  const unread = computed(() => (enabled.value ? unreadCount(options.items(), shown.value) : { count: 0, more: false }))

  /** 画面に入っている投稿を見たことにし、既読位置を進める */
  function sample() {
    const id = options.id()
    const root = options.root.value
    if (!id || !root || !root.isConnected) return
    const current = { top: window.scrollY, bottom: window.scrollY + window.innerHeight }
    const range = passedRange(prevRange, current, jumped)
    prevRange = current
    jumped = false
    const rendered = new Set<string>()
    for (const el of root.querySelectorAll<HTMLElement>(`[${FEED_KEY_ATTR}]`)) {
      const key = el.getAttribute(FEED_KEY_ATTR)
      if (!key) continue
      rendered.add(key)
      const rect = el.getBoundingClientRect()
      if (rect.height > 0 && overlaps({ top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY }, range)) seen.add(key)
    }
    if (!rendered.size) return
    const marker = store.get(id)
    // モデレーションなどで表示されていない投稿は、続きを途切れさせないよう見たことにする
    const next = advanceMarker(options.items(), marker, (item) => {
      const key = feedItemKey(item)
      return seen.has(key) || (marker !== null && !rendered.has(key))
    })
    if (next) store.set(id, next)
  }

  const throttled = useThrottleFn(sample, 200, true)
  useEventListener(
    window,
    'scroll',
    () => {
      if (enabled.value) throttled()
    },
    { passive: true },
  )
  watch(
    () => options.items().length,
    () => {
      if (enabled.value) nextTick(sample)
    },
  )
  onActivated(() => {
    // 別の画面から戻ったときは、その間のスクロールを通り過ぎたことにしない
    prevRange = null
    if (enabled.value) nextTick(sample)
  })

  /** ボタンでスクロールした (通り過ぎた投稿を見たことにしない) */
  function markJump() {
    jumped = true
  }

  return { enabled, shown, dividerAt, unread, resetShown, markJump, sample }
}
