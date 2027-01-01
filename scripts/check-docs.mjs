// 文書の検査: 相対リンクの先があるか、議事録が索引にあるか、TODO の番号が重なっていないか。
// 見ないもの: 見出し (#...) の有無、HTML の img・a、参照形式のリンク。
// 使い方: node scripts/check-docs.mjs [調べるフォルダ] (省くとリポジトリ全体)
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const root = resolve(process.argv[2] ?? '.')
const errors = []

/** すでに重なっている TODO の番号 (番号は振り直さない決まりなので、そのままにする) */
const KNOWN_DUPLICATES = new Set(['241'])

// git が無視するもの (node_modules・ビルドの出力など) は調べない。まだコミットしていない文書は調べる
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*.md'], {
  cwd: root,
  encoding: 'utf8',
})
  .split('\0')
  .filter((f) => f && existsSync(join(root, f)))

for (const file of files) {
  // コードの中の [a](b) はリンクではない
  const text = readFileSync(join(root, file), 'utf8')
    .replace(/^[ >]*(`{3,}|~{3,})[\s\S]*?^[ >]*\1/gm, '')
    .replace(/`[^`\n]*`/g, '')
  for (const [, target] of text.matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)) {
    if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) continue // 外部の URL・同じページの中・サイトの絶対パス
    let path = target.split(/[?#]/)[0]
    try {
      path = decodeURIComponent(path)
    } catch {
      // % の書き方が正しくないときは、そのままの名前で探す
    }
    if (!existsSync(join(root, dirname(file), path))) errors.push(`${file}: リンクの先がありません: ${target}`)
  }
}

const minutes = join(root, 'docs/minutes')
if (existsSync(minutes)) {
  const index = readFileSync(join(minutes, 'README.md'), 'utf8')
  for (const name of readdirSync(minutes)) {
    if (/^\d+-.*\.md$/.test(name) && !index.includes(`(./${name})`)) errors.push(`docs/minutes/${name}: 索引 (README.md) にありません`)
  }
}

const todo = join(root, 'docs/todo.md')
if (existsSync(todo)) {
  const seen = new Set()
  for (const [, n] of readFileSync(todo, 'utf8').matchAll(/^- \[[ ~x-]\] #(\d+)/gm)) {
    if (seen.has(n) && !KNOWN_DUPLICATES.has(n)) errors.push(`docs/todo.md: TODO の番号が重なっています: #${n}`)
    seen.add(n)
  }
}

for (const e of errors) console.error(`NG ${e}`)
process.stdout.write(errors.length ? `\n文書に ${errors.length} 件の問題があります\n` : `文書 ${files.length} 件: 問題ありません\n`)
process.exit(errors.length ? 1 : 0)
