import { logout, resume } from '@/lib/agent'
import { useAccountsStore } from '@/stores/accounts'
import { fetchPreferences, useBskyStore } from '@/stores/bsky'

/**
 * アカウントを切り替える。
 * 新しいアカウントの preferences (モデレーション設定・保存済みフィード等) を先に取得してから
 * アクティブにするため、切り替え直後の画面に前のアカウントの設定が使われることがない。
 */
export async function activateAccount(did: string): Promise<void> {
  const accounts = useAccountsStore()
  const bsky = useBskyStore()
  const agent = await resume(did)
  if (!agent) throw new Error('Not logged in')
  const loaded = await fetchPreferences(agent)
  bsky.reset()
  accounts.setActive(did)
  bsky.apply(loaded)
}

/**
 * ログアウトする。アクティブなアカウントだった場合は、残っている別のアカウントへ
 * (その preferences を読み込んだうえで) 切り替える。
 */
export async function signOutAccount(did: string): Promise<void> {
  const accounts = useAccountsStore()
  const bsky = useBskyStore()
  const wasActive = accounts.activeDid === did
  await logout(did)
  if (!wasActive) return
  bsky.reset()
  const next = accounts.activeDid
  if (next) {
    // 切り替え先の読み込みに失敗しても、ログアウト自体は完了させる (画面遷移時に再試行される)
    await activateAccount(next).catch(() => undefined)
  }
}
