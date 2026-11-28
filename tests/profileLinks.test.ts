import { describe, expect, it, vi } from 'vitest'
import { lexicons } from '@atproto/api'
import type { Agent, AppBskyActorProfile } from '@atproto/api'
import {
  MAX_LINKS,
  MAX_TITLE_BYTES,
  MAX_TITLE_GRAPHEMES,
  buildLinkRecord,
  buildLinkRefs,
  isLinkChanged,
  linkLabel,
  loadProfileLinks,
  moveLink,
  normalizeLinkUrl,
  planLinkSave,
  validateLinkTitle,
  validateLinkUrl,
  withProfileLinks,
  writeLinks,
} from '@/lib/profileLinks'
import type { EditableLink } from '@/lib/profileLinks'

const ME = 'did:plc:z72i7hdynmk6r22z27h6tvur'
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const NOW = '2026-11-28T00:00:00.000Z'

const saved = (rkey: string, url: string, title?: string): EditableLink => ({
  key: rkey,
  url,
  title: title ?? '',
  uri: `at://${ME}/app.bsky.actor.link/${rkey}`,
  cid: CID,
  record: { $type: 'app.bsky.actor.link', url, ...(title ? { title } : {}), createdAt: '2026-01-01T00:00:00.000Z' },
})

describe('上限は lexicon と一致する', () => {
  it('links は 10 件、title は 40 書記素 / 320 バイト', () => {
    const profile = lexicons.getDef('app.bsky.actor.profile') as unknown as { record: { properties: { links: { maxLength: number } } } }
    const link = lexicons.getDef('app.bsky.actor.link') as unknown as {
      record: { properties: { title: { maxGraphemes: number; maxLength: number } } }
    }
    expect(profile.record.properties.links.maxLength).toBe(MAX_LINKS)
    expect(link.record.properties.title.maxGraphemes).toBe(MAX_TITLE_GRAPHEMES)
    expect(link.record.properties.title.maxLength).toBe(MAX_TITLE_BYTES)
  })
})

describe('URL と名前の検証', () => {
  it('スキームがなければ https を補う', () => {
    expect(normalizeLinkUrl(' example.com/a ')).toBe('https://example.com/a')
    expect(normalizeLinkUrl('http://example.com')).toBe('http://example.com')
    expect(normalizeLinkUrl('')).toBe('')
  })
  it('https だけを許可する', () => {
    expect(validateLinkUrl('https://example.com')).toBeNull()
    expect(validateLinkUrl('')).toBe('required')
    expect(validateLinkUrl('http://example.com')).toBe('notHttps')
    expect(validateLinkUrl('javascript:alert(1)')).toBe('notHttps')
    expect(validateLinkUrl('https://')).toBe('invalid')
    expect(validateLinkUrl('https://exa mple.com')).toBe('invalid')
    expect(validateLinkUrl('https://example.com/' + 'a'.repeat(3000))).toBe('tooLong')
  })
  it('名前は 40 書記素まで', () => {
    expect(validateLinkTitle('あ'.repeat(40))).toBeNull()
    expect(validateLinkTitle('あ'.repeat(41))).toBe('tooLong')
    // 結合文字の絵文字は 1 書記素でもバイト数が多い
    expect(validateLinkTitle('👨‍👩‍👧‍👦'.repeat(20))).toBe('tooLong')
  })
  it('表示名がなければドメインを出す', () => {
    expect(linkLabel({ url: 'https://example.com/x', title: '' })).toBe('example.com')
    expect(linkLabel({ url: 'https://example.com/x', title: ' ブログ ' })).toBe('ブログ')
  })
})

describe('並べ替え', () => {
  it('上下に動かす (端では動かない)', () => {
    expect(moveLink([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
    expect(moveLink([1, 2, 3], 2, -1)).toEqual([1, 3, 2])
    expect(moveLink([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
    expect(moveLink([1, 2, 3], 2, 1)).toEqual([1, 2, 3])
  })
})

describe('レコード', () => {
  it('新しいリンクは lexicon の検証を通る', () => {
    const r = buildLinkRecord({ key: 'k', url: 'https://example.com', title: ' 例 ' }, NOW)
    expect(r).toEqual({ $type: 'app.bsky.actor.link', url: 'https://example.com', title: '例', createdAt: NOW })
    expect(() => lexicons.assertValidRecord('app.bsky.actor.link', r)).not.toThrow()
    const noTitle = buildLinkRecord({ key: 'k', url: 'https://example.com', title: '' }, NOW)
    expect(noTitle.title).toBeUndefined()
    expect(() => lexicons.assertValidRecord('app.bsky.actor.link', noTitle)).not.toThrow()
  })
  it('既存のリンクは createdAt を保ち、URL が変わったらアイコンを外す', () => {
    const icon = {
      $type: 'blob',
      ref: { $link: 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku' },
      mimeType: 'image/png',
      size: 10,
    }
    const base = saved('3abc', 'https://a.example', 'A')
    base.record = { ...base.record!, icon: icon as never }
    const sameUrl = buildLinkRecord({ ...base, title: 'B' }, NOW)
    expect(sameUrl.createdAt).toBe('2026-01-01T00:00:00.000Z')
    expect(sameUrl.icon).toBeDefined()
    const otherUrl = buildLinkRecord({ ...base, url: 'https://b.example' }, NOW)
    expect(otherUrl.icon).toBeUndefined()
    expect(() => lexicons.assertValidRecord('app.bsky.actor.link', otherUrl)).not.toThrow()
  })
  it('変更の有無', () => {
    const a = saved('3abc', 'https://a.example', 'A')
    expect(isLinkChanged(a)).toBe(false)
    expect(isLinkChanged({ ...a, title: 'A2' })).toBe(true)
    expect(isLinkChanged({ key: 'n', url: 'https://n.example', title: '' })).toBe(true)
  })
})

describe('保存の計画', () => {
  it('作成・更新・削除を分け、変更のないものは書かない', () => {
    const a = saved('3aaa', 'https://a.example', 'A')
    const b = saved('3bbb', 'https://b.example')
    const c = saved('3ccc', 'https://c.example')
    const links: EditableLink[] = [{ ...b, title: 'B' }, a, { key: 'new', url: 'https://new.example', title: '' }]
    const plan = planLinkSave(links, [a.uri!, b.uri!, c.uri!], NOW, ME)
    expect(plan.writes.map((w) => [w.index, w.write.$type])).toEqual([
      [0, 'com.atproto.repo.applyWrites#update'],
      [2, 'com.atproto.repo.applyWrites#create'],
    ])
    expect((plan.writes[0]!.write as { rkey: string }).rkey).toBe('3bbb')
    expect(plan.deletes).toEqual([{ $type: 'com.atproto.repo.applyWrites#delete', collection: 'app.bsky.actor.link', rkey: '3ccc' }])
    for (const w of plan.writes) expect(() => lexicons.assertValidRecord('app.bsky.actor.link', w.write.value)).not.toThrow()
  })
  it('他のリポジトリのレコードは書き換え・削除せず、新しく作る', () => {
    const other = { ...saved('3xxx', 'https://x.example'), uri: 'at://did:plc:other/app.bsky.actor.link/3xxx' }
    const plan = planLinkSave([{ ...other, title: 'X' }], [other.uri], NOW, ME)
    expect(plan.writes[0]!.write.$type).toBe('com.atproto.repo.applyWrites#create')
    expect(plan.deletes).toEqual([])
  })
  it('プロフィールの links は表示順の strongRef で、他のフィールドを保つ', () => {
    const a = saved('3aaa', 'https://a.example')
    const links: EditableLink[] = [{ key: 'new', url: 'https://new.example', title: '' }, a]
    const newUri = `at://${ME}/app.bsky.actor.link/3new`
    const refs = buildLinkRefs(links, new Map([[0, { uri: newUri, cid: CID }]]))
    expect(refs).toEqual([
      { uri: newUri, cid: CID },
      { uri: a.uri, cid: CID },
    ])
    const profile: AppBskyActorProfile.Record = {
      $type: 'app.bsky.actor.profile',
      displayName: 'Me',
      pinnedPost: { uri: `at://${ME}/app.bsky.feed.post/3kpin`, cid: CID },
      createdAt: NOW,
    }
    const next = withProfileLinks(profile, refs)
    expect(next).toMatchObject({ displayName: 'Me', pinnedPost: profile.pinnedPost, createdAt: NOW, links: refs })
    expect(() => lexicons.assertValidRecord('app.bsky.actor.profile', next)).not.toThrow()
    expect('links' in withProfileLinks(next, [])).toBe(false)
  })
})

describe('読み込みと書き込み', () => {
  const agentWith = (getRecord: (p: { collection: string; rkey: string }) => unknown, applyWrites = vi.fn()) =>
    ({ com: { atproto: { repo: { getRecord: vi.fn(async (p) => getRecord(p)), applyWrites } } } }) as unknown as Agent

  it('プロフィールの順にリンクを読み、消えたものは外す', async () => {
    const agent = agentWith(({ collection, rkey }) => {
      if (collection === 'app.bsky.actor.profile')
        return {
          data: {
            value: {
              links: [
                { uri: `at://${ME}/app.bsky.actor.link/3b`, cid: CID },
                { uri: `at://${ME}/app.bsky.actor.link/3gone`, cid: CID },
                { uri: `at://${ME}/app.bsky.actor.link/3a`, cid: CID },
              ],
            },
          },
        }
      if (rkey === '3gone') throw Object.assign(new Error('not found'), { error: 'RecordNotFound' })
      return { data: { cid: CID, value: { $type: 'app.bsky.actor.link', url: `https://${rkey}.example`, createdAt: NOW } } }
    })
    const links = await loadProfileLinks(agent, ME)
    expect(links.map((l) => l.url)).toEqual(['https://3b.example', 'https://3a.example'])
  })
  it('プロフィールがなければ空', async () => {
    const agent = agentWith(() => {
      throw Object.assign(new Error('not found'), { error: 'RecordNotFound' })
    })
    expect(await loadProfileLinks(agent, ME)).toEqual([])
  })
  it('applyWrites の結果を links の位置に対応付ける', async () => {
    const applyWrites = vi.fn(async () => ({
      data: {
        results: [
          { uri: `at://${ME}/app.bsky.actor.link/3u`, cid: CID },
          { uri: `at://${ME}/app.bsky.actor.link/3n`, cid: CID },
        ],
      },
    }))
    const agent = agentWith(() => null, applyWrites)
    const plan = planLinkSave(
      [
        { ...saved('3u', 'https://u.example'), title: 'U' },
        saved('3k', 'https://k.example'),
        { key: 'n', url: 'https://n.example', title: '' },
      ],
      [],
      NOW,
      ME,
    )
    const written = await writeLinks(agent, ME, plan)
    expect([...written.keys()]).toEqual([0, 2])
    expect(written.get(2)!.uri).toContain('/3n')
  })
})
