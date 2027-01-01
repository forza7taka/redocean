import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
let root
let dir

const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, env, stdio: 'pipe' })
const commit = () => git('commit', '-q', '--allow-empty', '-m', 'x')
// 送り先は手元のフォルダ。実際に送れるかどうかで確かめる
function push(...refs) {
  const r = spawnSync('git', ['push', '--dry-run', 'origin', ...refs], { cwd: dir, encoding: 'utf8', env })
  return r.status === 0 ? 'sent' : r.stderr.includes('送信を止めました') ? 'stopped' : r.stderr
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pre-push-'))
  dir = join(root, 'work')
  execFileSync('git', ['init', '-q', '--bare', join(root, 'remote')], { env })
  execFileSync('git', ['init', '-q', '-b', 'main', dir], { env })
  mkdirSync(join(dir, '.githooks'))
  cpSync(resolve('.githooks/pre-push'), join(dir, '.githooks/pre-push'))
  git('config', 'core.hooksPath', '.githooks')
  git('remote', 'add', 'origin', join(root, 'remote'))
  commit()
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('.githooks/pre-push', () => {
  it('昼は main へ送れる。夜のブランチは、送り先を main にしても送れない', () => {
    git('branch', 'loop/2027-01-01')
    expect(push('main')).toBe('sent')
    expect(push('loop/2027-01-01')).toBe('stopped')
    expect(push('loop/2027-01-01:main')).toBe('stopped')
    git('tag', 'v9.9.9')
    expect(push('v9.9.9')).toBe('sent')
  })

  it('昼でも、夜のコミットを番号で指定して送れない。cherry-pick したものは送れる', () => {
    git('switch', '-q', '-c', 'loop/2027-01-01')
    writeFileSync(join(dir, 'a.txt'), 'a')
    git('add', 'a.txt')
    commit()
    git('switch', '-q', '--detach')
    expect(push('HEAD:refs/heads/main')).toBe('stopped')
    git('switch', '-q', 'main')
    commit()
    git('-c', 'user.name=t', 'cherry-pick', 'loop/2027-01-01')
    expect(push('main')).toBe('sent')
  })

  it('夜のブランチにいる間は、送り先の書き方によらず止める', () => {
    git('switch', '-q', '-c', 'loop/2027-01-01')
    commit()
    for (const ref of ['main', 'HEAD:main', 'HEAD:refs/heads/main', 'HEAD:refs/tags/v9.9.9']) expect(push(ref)).toBe('stopped')
  })

  it('.loop/running がある間は、main にいても、別の作業ツリーからでも止める', () => {
    mkdirSync(join(dir, '.loop'))
    writeFileSync(join(dir, '.loop/running'), '')
    expect(push('main')).toBe('stopped')
    git('switch', '-q', '--detach')
    expect(push('HEAD:refs/heads/main')).toBe('stopped')
    git('worktree', 'add', '-q', '-b', 'other', join(root, 'other'))
    mkdirSync(join(root, 'other/.githooks'))
    cpSync(resolve('.githooks/pre-push'), join(root, 'other/.githooks/pre-push'))
    dir = join(root, 'other')
    expect(push('HEAD:main')).toBe('stopped')
  })
})
