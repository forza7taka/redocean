import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const script = resolve('scripts/scan-push.mjs')
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
let dir

const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, env })
function commit(text, message = 'x') {
  writeFileSync(join(dir, 'a.txt'), text)
  git('add', '-A')
  git('commit', '-q', '-m', message)
}
function run() {
  const r = spawnSync(process.execPath, [script, 'base..HEAD'], { cwd: dir, encoding: 'utf8', env })
  return { code: r.status, out: r.stdout + r.stderr }
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'scan-push-'))
  git('init', '-q')
  commit('はじめ\n')
  git('tag', 'base')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('scripts/scan-push.mjs', () => {
  it('問題のないコミットは通す', () => {
    commit('http://127.0.0.1:4173 と a@example.com\n', 'x\n\nCo-Authored-By: C <noreply@anthropic.com>')
    expect(run().code).toBe(0)
  })

  it('鍵のファイルと、調べるコミットがないときは失敗する', () => {
    expect(run().code).toBe(1)
    writeFileSync(join(dir, 'x.p12'), 'x')
    commit('b')
    expect(run().out).toContain('x.p12: 鍵や環境変数のファイル')
  })

  it('あとのコミットで消した値も見つけ、値は表示しない', () => {
    // この文字列で、このファイル自身が見つからないよう分けて書く
    const token = 'glp' + 'at-abcdefghij12345'
    commit(`${token}\n`)
    commit('消した\n', '番地 ' + ['192', '168', '1', '2'].join('.'))
    commit('個人 a@mail.foo.co' + '.jp\n', '+++ 差分の貼り付け\n\n鍵 ' + token)
    commit('バイナリ\0' + token)
    commit('-----BEGIN ' + 'PRIVATE KEY-----\nMIIabc\n')
    const { code, out } = run()
    expect(code).toBe(1)
    expect(out).toContain('a.txt: GitLab のトークン')
    expect(out).toContain('a.txt: 秘密鍵')
    expect(out).toContain('a.txt: メールアドレス')
    expect(out).toContain('コミットメッセージ: GitLab のトークン')
    expect(out.match(/a\.txt: GitLab のトークン/g)).toHaveLength(2)
    expect(out).toContain('コミットメッセージ: 内部の IP アドレス')
    expect(out).not.toContain(token)
  })

  it('公開の問い合わせ先だけは通し、ほかのアドレスは同じ行にあっても止める', () => {
    const at = '@'
    const support = `support${at}forza7.jp`
    commit(`${support}\n| 連絡先 | ${support} |\n${support}。\n`, support)
    expect(run()).toMatchObject({ code: 0 })
    for (const bad of [
      `${support} と a${at}mail.foo.com`,
      `info${at}forza7.jp`,
      `x${support}`,
      `${support}.foo.com`,
      `support${at}foo.jp`,
    ]) {
      git('tag', '-f', 'base')
      commit(`${bad}\n`)
      expect(run().out, bad).toContain('a.txt: メールアドレス')
    }
  })
})
