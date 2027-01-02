import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// macOS の sh (bash 3.2) は、$name の直後の日本語を変数名の一部と読む。Linux では動くので、書き方で見つける (#296)
const BAD = /\$[A-Za-z_]\w*[^\x00-\x7F]/ // eslint-disable-line no-control-regex

describe('シェルの変数名の直後に日本語を続けない (${name} と書く)', () => {
  const files = [
    ...readdirSync('.githooks').map((f) => `.githooks/${f}`),
    ...readdirSync('scripts')
      .filter((f) => f.endsWith('.sh'))
      .map((f) => `scripts/${f}`),
    ...readdirSync('.github/workflows').map((f) => `.github/workflows/${f}`),
  ]

  it('見つけたい書き方だけに当たる', () => {
    expect(BAD.test('echo "$night。"')).toBe(true)
    expect(BAD.test('echo "${night}。" "$night" "$night "')).toBe(false)
  })

  it.each(files)('%s', (file) => {
    const lines = readFileSync(file, 'utf8').split('\n')
    expect(lines.filter((l) => !l.trimStart().startsWith('#') && BAD.test(l))).toEqual([])
  })
})
