import { describe, expect, it } from 'vitest'
import { CIRCLE_SPACE_TYPE, GROUP_SPACE_TYPE, PERSONAL_SPACE_TYPE } from '@/lib/space'
import { inviteUrl, isAccessRevoked, joinedRkey, parseSharedRef } from '@/lib/spaceShare'

const OWNER = 'did:plc:owner'

describe('共有するスペースの参照 (#220・#221)', () => {
  it('親しい友だち・グループの参照だけを受け付ける', () => {
    expect(parseSharedRef(`at:space/${OWNER}/${CIRCLE_SPACE_TYPE}/friends`)).toMatchObject({
      authority: OWNER,
      type: CIRCLE_SPACE_TYPE,
      skey: 'friends',
    })
    expect(parseSharedRef(`at:space/${OWNER}/${GROUP_SPACE_TYPE}/3abc`)?.type).toBe(GROUP_SPACE_TYPE)
    // 自分だけのスペースや、他のアプリのスペースは招待として受け付けない
    expect(parseSharedRef(`at:space/${OWNER}/${PERSONAL_SPACE_TYPE}/self`)).toBe(null)
    expect(parseSharedRef(`at:space/${OWNER}/com.example.forum/1`)).toBe(null)
    expect(parseSharedRef('javascript:alert(1)')).toBe(null)
  })

  it('招待のリンクは redocean の参加の画面で、参照だけを含む', () => {
    const ref = `at:space/${OWNER}/${CIRCLE_SPACE_TYPE}/friends`
    const url = new URL(inviteUrl(ref, 'https://redocean.forza7.org'))
    expect(url.origin).toBe('https://redocean.forza7.org')
    expect(url.pathname).toBe('/spaces/join')
    expect([...url.searchParams.keys()]).toEqual(['ref'])
    expect(url.searchParams.get('ref')).toBe(ref)
  })

  it('参加の記録の rkey は参照から決まり、record-key の文字だけ', async () => {
    const a = await joinedRkey(`at:space/${OWNER}/${CIRCLE_SPACE_TYPE}/friends`)
    expect(a).toBe(await joinedRkey(`at:space/${OWNER}/${CIRCLE_SPACE_TYPE}/friends`))
    expect(a).not.toBe(await joinedRkey(`at:space/${OWNER}/${CIRCLE_SPACE_TYPE}/other`))
    expect(a).toMatch(/^[a-z2-7]{32}$/)
  })

  it('外された・消されたスペースを見分ける', () => {
    expect(isAccessRevoked({ status: 400, error: 'SpaceNotFound' })).toBe(true)
    expect(isAccessRevoked({ status: 400, error: 'SpaceDeleted' })).toBe(true)
    expect(isAccessRevoked(new TypeError('Failed to fetch'))).toBe(false)
  })
})
