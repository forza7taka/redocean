/**
 * ログアウトしたときに、そのアカウントの分だけメモリから消すための仕組み (#226)。
 * 非公開のブックマークの状態・スペースの credential と鍵など、ページを開いている間だけ持つものを、
 * 同じ端末を続けて使う人に残さないようにする。
 * 各モジュールが読み込まれたときに登録する (読み込まれていなければ、消すものも無い)。
 * agent.ts から呼ぶので、このファイルは他のモジュールに依存しない。
 */
const hooks = new Set<(did: string) => void>()

export function onLogout(fn: (did: string) => void): void {
  hooks.add(fn)
}

export function runLogoutHooks(did: string): void {
  for (const fn of hooks) {
    try {
      fn(did)
    } catch {
      // 消すのに失敗しても、ログアウトは続ける
    }
  }
}
