import { computed, ref, watch } from 'vue'

/**
 * 表示を端末側で絞り込む一覧 (画像だけの列・ホームの絞り込み) で、
 * 表示が増えない読み込みが続いたら自動の読み込みを止める (延々と取得し続けないように)。
 */

/** 表示が増えない読み込みがこの回数続いたら止める */
export const AUTO_LOAD_MAX_BARREN = 3

/** 読み込みが終わったあとの「表示が増えなかった回数」。増えたら 0 に戻す */
export function barrenAfterLoad(prev: number, before: number, after: number): number {
  return after > before ? 0 : prev + 1
}

/** 自動の読み込みを止めるか */
export function isAutoLoadPaused(barren: number, max = AUTO_LOAD_MAX_BARREN): boolean {
  return barren >= max
}

export function useAutoLoadGuard(options: {
  /** 絞り込みが効いているか (効いていないときは数えない) */
  active: () => boolean
  /** 自動の読み込みが有効か (無限スクロールの設定) */
  auto: () => boolean
  loading: () => boolean
  /** 表示している件数 */
  shown: () => number
  /** 読み込んだ件数 (減ったら読み込み直しとみなして数え直す) */
  loaded: () => number
}) {
  const barren = ref(0)
  const counting = () => options.active() && options.auto()
  const paused = computed(() => counting() && isAutoLoadPaused(barren.value))
  let before = 0
  watch(options.loading, (loading, was) => {
    if (loading) {
      before = options.shown()
      return
    }
    if (!was || !counting()) return
    barren.value = barrenAfterLoad(barren.value, before, options.shown())
  })
  // 読み込み直し (reset) のあと・絞り込みや設定を変えたときは数え直す
  watch(options.loaded, (n, old) => {
    if (n < old) barren.value = 0
  })
  watch(counting, () => (barren.value = 0))

  /** 止めているときに「さらに読み込む」を押したら、もう数回は自動で読み込む */
  function resume() {
    if (paused.value) barren.value = 0
  }
  function reset() {
    barren.value = 0
  }
  return { paused, resume, reset }
}
