// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { findFencedBlocks, splitCode, splitInlineCode } from '@/lib/codeBlocks'
import { highlightCode, htmlToNodes, nodesToText } from '@/lib/highlight'

describe('コードの検出', () => {
  it('``` で囲んだブロックと言語名を読む', () => {
    const blocks = findFencedBlocks('見て\n```ts\nconst a = 1\n```\nおわり')
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({ code: 'const a = 1', lang: 'ts' })
  })

  it('1 行の ``` も読み、言語名は改行が続くときだけ読む', () => {
    expect(findFencedBlocks('```foo bar```')[0]).toMatchObject({ code: 'foo bar', lang: '' })
  })

  it('中身が空・閉じていないものはブロックにしない', () => {
    expect(findFencedBlocks('``````')).toEqual([])
    expect(findFencedBlocks('```js\nconst a = 1')).toEqual([])
  })

  it('インラインコードを分ける', () => {
    expect(splitInlineCode('a `b` c')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'inline', text: 'b' },
      { kind: 'text', text: ' c' },
    ])
    // 改行をまたぐものや閉じていないものはそのまま
    expect(splitInlineCode('a `b\nc d')).toEqual([{ kind: 'text', text: 'a `b\nc d' }])
  })

  it('ブロックの前後の改行を除き、facets の断片はそのまま残す', () => {
    const out = splitCode([
      { text: 'コード\n```js\nlet x\n```\n詳しくは ', plain: true },
      { text: 'https://example.com', plain: false },
    ])
    expect(out).toEqual([
      { kind: 'text', text: 'コード' },
      { kind: 'block', code: 'let x', lang: 'js' },
      { kind: 'text', text: '詳しくは ' },
      { kind: 'piece', index: 1 },
    ])
  })

  it('facets (リンクなど) を含むブロックはコードとして扱わない', () => {
    const out = splitCode([
      { text: '```\n', plain: true },
      { text: '@alice.test', plain: false },
      { text: '\n```', plain: true },
    ])
    expect(out.some((o) => o.kind === 'block')).toBe(false)
    expect(out).toContainEqual({ kind: 'piece', index: 1 })
  })
})

describe('シンタックスハイライト', () => {
  it('言語を指定すると色分けの span ができ、文字列は元のまま', () => {
    const code = 'const a = "x" // c'
    const nodes = highlightCode(code, 'js')
    expect(nodes).not.toBeNull()
    expect(nodesToText(nodes!)).toBe(code)
    expect(JSON.stringify(nodes)).toContain('hljs-keyword')
  })

  it('HTML のようなコードも文字列として扱う', () => {
    const code = '<img src=x onerror="alert(1)">'
    const nodes = highlightCode(code, 'html')!
    expect(nodesToText(nodes)).toBe(code)
    // 木には span と文字列しかない
    const walk = (list: typeof nodes): boolean =>
      list.every((n) => typeof n === 'string' || (Object.keys(n).sort().join() === 'children,cls' && walk(n.children)))
    expect(walk(nodes)).toBe(true)
  })

  it('span 以外の要素や属性は捨てる', () => {
    const nodes = htmlToNodes('<span class="hljs-string" onclick="x">a</span><img src=x><b>b</b>')
    expect(nodes).toEqual([{ cls: 'hljs-string', children: ['a'] }, 'b'])
  })

  it('言語が分からず判定も弱いものは色を付けない', () => {
    expect(highlightCode('これは普通の文章です', '')).toBeNull()
  })
})
