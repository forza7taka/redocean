import { describe, expect, it } from 'vitest'
import { lexicons } from '@atproto/api'
import { followUpTexts, postFollowUps } from '@/lib/threadCompose'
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
