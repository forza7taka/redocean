// プッシュの前に、まだ送っていない全コミットの追加分とコミットメッセージに、公開してはいけないものがないか調べる。
// 使い方: node scripts/scan-push.mjs [範囲] (省くと origin/main..HEAD。先に git fetch origin main)
// 見つけた値は表示しない。形の決まったものしか見つけられないので、差分も読む。
import { execFileSync } from 'node:child_process'

const PATTERNS = {
  秘密鍵: /BEGIN [A-Z ]*PRIVATE KEY-----(?!\\n\[)/,
  'GitLab のトークン': /\bgl(pat|rt|dt|cbt|ptt)-[\w-]{10,}/,
  'GitHub のトークン': /\b(gh[pousr]_\w{20,}|github_pat_\w{20,})/,
  'クラウドの API キー': /\b(AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|sk-[\w-]{20,})/,
  '内部の IP アドレス': /\b(192\.168|10\.\d{1,3}|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
  'GitLab の MR の URL': /\/-\/merge_requests\/\d/,
  JWT: /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}/,
  'URL の中のパスワード': /:\/\/[^\s/:@]+:[^\s/@]{3,}@/,
  // 見本の abcd-efgh-ijkl-mnop は除く
  アプリパスワードの形: /(?<![\w-])(?!abcd-efgh)[a-z2-7]{4}(-[a-z2-7]{4}){3}(?![\w-])/,
  // パッケージの版 (@scope/name@1.2.3) は、@ のあとが数字なので当たらない。
  // support@forza7.jp は、案内のページとストアに公開している問い合わせ先 (ユーザーが決めた。2027-01-02)。ほかの forza7.jp のアドレスは止める
  メールアドレス:
    /(?<![\w.+-])(?!support@forza7\.jp(?![\w-]|\.\w))[\w.+-]+@(?!(example\.(com|net|org)|anthropic\.com|github\.com|users\.noreply\.github\.com)\b)[a-z][\w-]*(\.[\w-]+)*\.(com|net|org|jp|dev|io|me|app|info|biz)\b/i,
}

// 中身を見るまでもなく、入れてはいけないファイル
const KEY_FILE = /(\.(jks|keystore|p12|p8|pem|mobileprovision)|(^|\/)\.env)$/

const range = process.argv[2] ?? 'origin/main..HEAD'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })
const hashes = git('rev-list', range).split('\n').filter(Boolean)
if (!hashes.length) {
  console.error('NG 調べるコミットがありません (コミットの前か、もう送ったあとです)')
  process.exit(1)
}

let found = 0
function check(hash, where, line) {
  for (const [name, re] of Object.entries(PATTERNS)) {
    if (!re.test(line)) continue
    found++
    console.error(`NG ${hash.slice(0, 7)} ${where}: ${name}`)
  }
}

for (const hash of hashes) {
  for (const line of git('log', '-1', '--format=%B', hash).split('\n')) check(hash, 'コミットメッセージ', line)
  // -m: マージの中身も見る。--text: バイナリの中身も見る
  let file = ''
  let inHunk = false
  for (const line of git('show', '-m', '--text', '--no-color', '--no-ext-diff', '--format=', hash).split('\n')) {
    if (line.startsWith('diff --git ')) inHunk = false
    else if (line.startsWith('@@ ')) inHunk = true
    else if (!inHunk && line.startsWith('+++ b/')) {
      file = line.slice(6).replace(/\t$/, '')
      if (KEY_FILE.test(file)) {
        found++
        console.error(`NG ${hash.slice(0, 7)} ${file}: 鍵や環境変数のファイル`)
      }
    } else if (inHunk && line.startsWith('+')) check(hash, file, line.slice(1))
  }
}
process.stdout.write(
  found ? `\n${found} か所に、公開してはいけない疑いのあるものがあります\n` : `${hashes.length} コミット: 見つかりません\n`,
)
process.exit(found ? 1 : 0)
