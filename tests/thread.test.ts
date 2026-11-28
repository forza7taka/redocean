import { describe, expect, it } from 'vitest'
import { countReplies, toggleCollapsed } from '@/lib/thread'

const tv = (replies: unknown[] = []) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: {}, replies })

describe('返信の折りたたみ', () => {
  it('読み込み済みの子孫の返信を数える (見られない投稿も 1 件)', () => {
    const tree = tv([tv([tv(), tv()]), { $type: 'app.bsky.feed.defs#blockedPost', uri: 'at://x' }, tv()])
    expect(countReplies(tree)).toBe(5)
    expect(countReplies(tv())).toBe(0)
    expect(countReplies(null)).toBe(0)
  })

  it('折りたたみを切り替える (元の Set は変えない)', () => {
    const a = new Set<string>()
    const b = toggleCollapsed(a, 'at://1')
    expect(a.size).toBe(0)
    expect(b.has('at://1')).toBe(true)
    expect(toggleCollapsed(b, 'at://1').has('at://1')).toBe(false)
  })
})
