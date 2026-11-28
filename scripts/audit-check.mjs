// 依存パッケージの脆弱性チェック (npm audit)。
// 重大度が high / critical の指摘があれば失敗する。ただし、修正できない理由が分かっているものは ALLOWED で除外する。
// 除外を足すときは、理由と TODO 番号を書き、docs/todo.md の見送り欄にも記録すること。
import { execFileSync } from 'node:child_process'

/** 除外する脆弱性 (GitHub Advisory の ID) */
const ALLOWED = {
  // zod 3 系: 修正版は zod 4.6.6 以降のみ。@atproto/api (0.32.x) が zod 3 を要求するため更新できない (TODO #13)
  'GHSA-mrhx-c7xc-m3w5': 'zod 3: 修正版がなく @atproto/api が未対応 (TODO #13)',
}
const FAIL_LEVELS = new Set(['high', 'critical'])

let report
try {
  report = execFileSync('npm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
} catch (e) {
  // npm audit は脆弱性があると終了コードが 0 以外になる。出力 (JSON) はそのまま使う
  report = e.stdout
}
const data = JSON.parse(report)
if (data.error) {
  console.error('npm audit failed:', data.error)
  process.exit(1)
}

const findings = new Map()
for (const vuln of Object.values(data.vulnerabilities ?? {})) {
  for (const via of vuln.via) {
    if (typeof via !== 'object') continue // ほかのパッケージ経由 (根本の指摘は別に数える)
    const id = (via.url ?? '').split('/').pop() || via.title
    findings.set(id, { id, severity: via.severity, title: via.title, pkg: via.name, range: via.range })
  }
}

let failed = 0
for (const f of findings.values()) {
  const allowed = ALLOWED[f.id]
  const blocking = FAIL_LEVELS.has(f.severity) && !allowed
  if (blocking) failed++
  process.stdout.write(
    `${blocking ? 'NG ' : allowed ? 'ALLOW' : 'OK '} ${f.severity} ${f.id} ${f.pkg} ${f.range} — ${allowed ?? f.title}\n`,
  )
}
process.stdout.write(failed ? `\n${failed} 件の脆弱性 (high 以上) があります\n` : '\n重大度 high 以上の未対応の脆弱性はありません\n')
process.exit(failed ? 1 : 0)
