/* eslint-disable no-console -- 起動結果を端末に出す CLI のため */
// 手元で動かすテスト用の PDS と PLC (Bluesky 公式の @atproto/dev-env)。
// - PLC (DID の登録先) も手元で動かすため、DID や投稿は外の Bluesky のネットワークに出ない
// - データはメモリと一時フォルダに置く。止めると消え、起動するたびにテスト用アカウントを作り直す
// - テスト用アカウントのパスワードは .accounts.json (git の対象外) に置き、なければ作る
// 使い方: cd tools/dev-pds && npm install && npm start
//   PDS:  http://localhost:2583  (redocean のログイン画面の「サーバー」に入れる)
//   PLC:  http://localhost:2582
import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import fsp from 'node:fs/promises'
import path from 'node:path'

// Windows ではフォルダ名に「:」を使えない。PDS はアカウントごとのデータを did:plc:… という名前のフォルダに置くため、
// この起動スクリプトの中だけ、パスの部品のうち DID の「:」を「_」に置き換える (テスト用の PDS だけの対処)
if (process.platform === 'win32') {
  const join = path.join
  path.join = (...parts) => join(...parts.map((p) => (typeof p === 'string' && /^did:[a-z]+:/.test(p) ? p.replaceAll(':', '_') : p)))
  // Windows はフォルダの fsync を許さない (EPERM)。鍵ファイルを書いたあとのフォルダの fsync だけ失敗を無視する
  const open = fsp.open
  fsp.open = async (...args) => {
    const handle = await open(...args)
    const sync = handle.sync.bind(handle)
    handle.sync = async () => {
      try {
        await sync()
      } catch (e) {
        if (e?.code !== 'EPERM') throw e
      }
    }
    return handle
  }
}

const { AtpAgent } = await import('@atproto/api')
const { TestNetworkNoAppView } = await import('@atproto/dev-env')

const PDS_PORT = Number(process.env.PDS_PORT ?? 2583)
const PLC_PORT = Number(process.env.PLC_PORT ?? 2582)
const ACCOUNTS_FILE = fileURLToPath(new URL('./.accounts.json', import.meta.url))

/** テスト用アカウント (ハンドルは dev-env の既定のドメイン .test) */
function loadAccounts() {
  // あるか確かめてから読むと、その間に変わるおそれがある (CodeQL js/file-system-race)。まず読み、なければ作る
  try {
    return JSON.parse(readFileSync(ACCOUNTS_FILE, 'utf8'))
  } catch (e) {
    if (e?.code !== 'ENOENT') throw e
  }
  const password = () => randomBytes(18).toString('base64url')
  const accounts = [
    { handle: 'redocean-a.test', email: 'redocean-a@example.test', password: password() },
    { handle: 'redocean-b.test', email: 'redocean-b@example.test', password: password() },
  ]
  writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  return accounts
}

const network = await TestNetworkNoAppView.create({
  plc: { port: PLC_PORT },
  pds: { port: PDS_PORT, hostname: 'localhost' },
})

const accounts = loadAccounts()
const agent = new AtpAgent({ service: network.pds.url })
for (const a of accounts) {
  const { data } = await agent.com.atproto.server.createAccount({ handle: a.handle, email: a.email, password: a.password })
  console.log(`account  ${a.handle}  ${data.did}`)
}
console.log(`PDS      ${network.pds.url}`)
console.log(`PLC      ${network.plc.url}`)
console.log(`passwords: ${ACCOUNTS_FILE}`)
console.log('ready')

const stop = async () => {
  await network.close()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
