import { beforeEach, describe, expect, it } from 'vitest'
import { closeNotice, currentNotice, toastQueue, useToast } from '@/common/toast'

const shown = () => currentNotice.value && [currentNotice.value.text, currentNotice.value.failed]

describe('進行中の知らせ (#274)', () => {
  beforeEach(() => {
    toastQueue.value = []
    while (currentNotice.value) closeNotice(currentNotice.value.id)
  })

  it('終わるまで出し続け、ほかの通知はキューで待たせない', async () => {
    const toast = useToast()
    let finish = () => {}
    const done = toast.during('取得中', '失敗', () => new Promise<void>((r) => (finish = r)))
    expect(shown()).toEqual(['取得中', false])
    toast.error('別の失敗')
    expect(toastQueue.value.map((i) => i.text)).toEqual(['別の失敗'])
    finish()
    await done
    expect(shown()).toBeUndefined()
  })

  it('失敗したら、キューを通さずに失敗の知らせに替える。閉じた知らせでも、失敗は知らせる', async () => {
    for (const closed of [false, true]) {
      let fail = (_: Error) => {}
      const done = useToast().during('取得中', '失敗', () => new Promise((_, reject) => (fail = reject)))
      if (closed) closeNotice(currentNotice.value!.id)
      fail(new Error('x'))
      await done
      expect(shown()).toEqual(['失敗', true])
      expect(toastQueue.value).toEqual([])
      closeNotice(currentNotice.value!.id)
      expect(shown()).toBeUndefined()
    }
  })

  it('失敗のあとにやり直して成功したら、前の失敗の知らせは残らない', async () => {
    const toast = useToast()
    await toast.during('取得中', '失敗', () => Promise.reject(new Error('x')))
    expect(shown()).toEqual(['失敗', true])
    await toast.during('取得中', '失敗', async () => undefined)
    expect(shown()).toBeUndefined()
  })

  it('2 つ重なったときは、両方が終わるまで出す', async () => {
    const toast = useToast()
    const finish: (() => void)[] = []
    const run = (text: string) => toast.during(text, '失敗', () => new Promise<void>((r) => finish.push(r)))
    const a = run('A')
    const b = run('B')
    expect(shown()).toEqual(['B', false])
    finish[1]!()
    await b
    expect(shown()).toEqual(['A', false])
    finish[0]!()
    await a
    expect(shown()).toBeUndefined()
  })
})
