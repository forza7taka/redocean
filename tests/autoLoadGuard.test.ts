import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import { AUTO_LOAD_MAX_BARREN, barrenAfterLoad, isAutoLoadPaused, useAutoLoadGuard } from '@/lib/autoLoadGuard'

describe('表示が増えない読み込みの判定', () => {
  it('増えたら 0 に戻し、増えなければ数える', () => {
    expect(barrenAfterLoad(2, 5, 6)).toBe(0)
    expect(barrenAfterLoad(0, 5, 5)).toBe(1)
    expect(barrenAfterLoad(1, 5, 5)).toBe(2)
    // 絞り込みの数え直しで減ったときも、増えていないので数える
    expect(barrenAfterLoad(1, 5, 3)).toBe(2)
  })

  it('上限の回数で止める', () => {
    expect(isAutoLoadPaused(AUTO_LOAD_MAX_BARREN - 1)).toBe(false)
    expect(isAutoLoadPaused(AUTO_LOAD_MAX_BARREN)).toBe(true)
    expect(isAutoLoadPaused(1, 1)).toBe(true)
  })
})

describe('useAutoLoadGuard', () => {
  function setup() {
    const active = ref(true)
    const auto = ref(true)
    const loading = ref(false)
    const shown = ref(0)
    const loaded = ref(0)
    const guard = useAutoLoadGuard({
      active: () => active.value,
      auto: () => auto.value,
      loading: () => loading.value,
      shown: () => shown.value,
      loaded: () => loaded.value,
    })
    async function load(addShown: number, addLoaded = 30) {
      loading.value = true
      await nextTick()
      shown.value += addShown
      loaded.value += addLoaded
      loading.value = false
      await nextTick()
    }
    return { active, auto, loading, shown, loaded, guard, load }
  }

  it('表示が増えない読み込みが続いたら止め、増えれば続ける', async () => {
    const { guard, load } = setup()
    await load(0)
    await load(0)
    expect(guard.paused.value).toBe(false)
    await load(1)
    await load(0)
    await load(0)
    expect(guard.paused.value).toBe(false)
    await load(0)
    expect(guard.paused.value).toBe(true)
    // 「さらに読み込む」で再開する
    guard.resume()
    expect(guard.paused.value).toBe(false)
  })

  it('無限スクロールがオフ・絞り込みなしのときは数えない', async () => {
    const { guard, load, auto, active } = setup()
    auto.value = false
    for (let i = 0; i < 4; i++) await load(0)
    expect(guard.paused.value).toBe(false)
    auto.value = true
    active.value = false
    await nextTick()
    for (let i = 0; i < 4; i++) await load(0)
    expect(guard.paused.value).toBe(false)
  })

  it('読み込み直し (読み込んだ件数が減る) のあとは数え直す', async () => {
    const { guard, load, loaded, shown } = setup()
    for (let i = 0; i < 3; i++) await load(0)
    expect(guard.paused.value).toBe(true)
    loaded.value = 0
    shown.value = 0
    await nextTick()
    expect(guard.paused.value).toBe(false)
  })
})
