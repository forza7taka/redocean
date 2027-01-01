import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const script = resolve('scripts/check-docs.mjs')
// git のフックの中から動くと GIT_DIR などが渡ってくる。元のリポジトリに触らないよう外す
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
let dir

function run() {
  const r = spawnSync(process.execPath, [script, dir], { encoding: 'utf8', env })
  return { code: r.status, out: r.stdout + r.stderr }
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'check-docs-'))
  execFileSync('git', ['init', '-q', dir], { env })
  mkdirSync(join(dir, 'docs/minutes'), { recursive: true })
  writeFileSync(join(dir, 'docs/minutes/01-a.md'), '# a\n[todo](../todo.md#x) [外](https://example.com/) `[例](./ない.md)`\n')
  writeFileSync(join(dir, 'docs/minutes/README.md'), '| 1 | [a](./01-a.md) |\n')
  writeFileSync(join(dir, 'docs/todo.md'), '- [x] #1 a\n- [ ] #2 b (#1 から分離)\n')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('scripts/check-docs.mjs', () => {
  it('問題のない文書は通す', () => {
    expect(run()).toMatchObject({ code: 0 })
  })

  it('リンク切れ・索引の漏れ・番号の重なりで失敗する', () => {
    writeFileSync(join(dir, 'docs/minutes/02-b.md'), '[切れ](./none.md)\n')
    writeFileSync(join(dir, 'docs/todo.md'), '- [x] #1 a\n- [ ] #1 b\n')
    const { code, out } = run()
    expect(code).toBe(1)
    expect(out).toContain('リンクの先がありません: ./none.md')
    expect(out).toContain('02-b.md: 索引')
    expect(out).toContain('番号が重なっています: #1')
  })
})
