import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import { followUpTexts, postFollowUps, threadNumbers, withThreadNumber } from '@/lib/threadCompose'
import type { StrongRef, ThreadPosition } from '@/lib/threadCompose'

const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const ref = (n: number): StrongRef => ({ uri: `at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3n2ozugncr2${n}`, cid: CID })

describe('スレッドの続き (#127)', () => {
  it('空の続きは除く', () => {
    expect(followUpTexts([{ text: ' a ' }, { text: '  ' }, { text: 'b' }])).toEqual(['a', 'b'])
  })

  it('続きを前の投稿への返信として順に投稿し、root は変えない', async () => {
    const calls: { text: string; reply: ThreadPosition }[] = []
    let n = 1
    const result = await postFollowUps(['2 件目', '3 件目'], { root: ref(0), parent: ref(0) }, async (text, reply) => {
      calls.push({ text, reply })
      return ref(n++)
    })
    expect(result.failedAt).toBeNull()
    expect(calls.map((c) => c.reply)).toEqual([
      { root: ref(0), parent: ref(0) },
      { root: ref(0), parent: ref(1) },
    ])
    expect(result.position).toEqual({ root: ref(0), parent: ref(2) })
    for (const c of calls) {
      const record = { $type: 'app.bsky.feed.post', text: c.text, createdAt: new Date().toISOString(), reply: c.reply }
      expect(() => lexicons.assertValidRecord('app.bsky.feed.post', record)).not.toThrow()
    }
  })

  it('返信から始めたスレッドは、元のスレッドの root を引き継ぐ', async () => {
    const replies: ThreadPosition[] = []
    await postFollowUps(['続き'], { root: ref(9), parent: ref(0) }, async (_t, reply) => {
      replies.push(reply)
      return ref(1)
    })
    expect(replies[0]).toEqual({ root: ref(9), parent: ref(0) })
  })

  it('途中で失敗したら止め、続きから投稿するための位置を返す', async () => {
    let count = 0
    const result = await postFollowUps(['2', '3', '4'], { root: ref(0), parent: ref(0) }, async () => {
      count++
      if (count === 2) throw new Error('network')
      return ref(count)
    })
    expect(count).toBe(2)
    expect(result.failedAt).toBe(1)
    expect(result.posted).toEqual([ref(1)])
    expect(result.position).toEqual({ root: ref(0), parent: ref(1) })
  })
})

describe('スレッドの連番 (#195)', () => {
  it('末尾に改行して n/全体 を付け、末尾の空白はそろえる', () => {
    expect(withThreadNumber('本文', 1, 3)).toBe('本文\n1/3')
    expect(withThreadNumber('本文 \n', 2, 3)).toBe('本文\n2/3')
  })

  it('続きの投稿に、何件目かの添字を渡す', async () => {
    const seen: number[] = []
    await postFollowUps(['a', 'b'], { root: ref(0), parent: ref(0) }, async (_t, _r, index) => {
      seen.push(index)
      return ref(index + 1)
    })
    expect(seen).toEqual([0, 1])
  })
})

describe('スレッドの番号の決め方 (#195、いじわるテストの指摘)', () => {
  it('本文が空 (画像だけ) なら改行を入れない', () => {
    expect(withThreadNumber('', 1, 2)).toBe('1/2')
  })

  it('空の続きは数えず、投稿済みの件数から通しで数える', () => {
    expect(threadNumbers(0, [{ text: 'a' }, { text: ' ' }, { text: 'b' }])).toEqual({ first: 1, total: 3, positions: [2, null, 3] })
    expect(threadNumbers(2, [{ text: 'c' }])).toEqual({ first: 3, total: 4, positions: [4] })
  })

  it('途中で失敗したあとは、最初に送った時点の全体の件数を保つ', () => {
    expect(threadNumbers(2, [{ text: 'c' }], 5).total).toBe(5)
  })
})
