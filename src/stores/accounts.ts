import { defineStore } from 'pinia'
import type { AtpSessionData } from '@atproto/api'
import { isSignedIn } from '@/types'
import type { Account, AnyProfileView } from '@/types'

/**
 * ログイン済みアカウント (マルチアカウント) の一覧とアクティブアカウント。
 * パスワードは保持せず、@atproto/api のセッション (accessJwt / refreshJwt) のみ保存する。
 * OAuth のアカウントはトークンを OAuth クライアント (IndexedDB) が持ち、ここには oauth: true だけを置く。
 */
export const useAccountsStore = defineStore('accounts', {
  state: () => ({
    accounts: [] as Account[],
    activeDid: null as string | null,
  }),
  getters: {
    active: (s): Account | null => s.accounts.find((a) => a.did === s.activeDid) ?? null,
    isLoggedIn(): boolean {
      return isSignedIn(this.active)
    },
  },
  actions: {
    upsertAccount(account: Account) {
      const index = this.accounts.findIndex((a) => a.did === account.did)
      if (index === -1) {
        this.accounts.push(account)
      } else {
        this.accounts[index] = { ...this.accounts[index], ...account }
      }
    },
    setSession(did: string, session: AtpSessionData) {
      const account = this.accounts.find((a) => a.did === did)
      if (account) {
        account.session = session
        account.oauth = false
        account.handle = session.handle ?? account.handle
      }
    },
    clearSession(did: string) {
      const account = this.accounts.find((a) => a.did === did)
      if (account) {
        delete account.session
        account.oauth = false
      }
    },
    setProfile(did: string, profile: AnyProfileView) {
      const account = this.accounts.find((a) => a.did === did)
      if (account) {
        account.displayName = profile.displayName
        account.avatar = profile.avatar
        account.handle = profile.handle
      }
    },
    removeAccount(did: string) {
      this.accounts = this.accounts.filter((a) => a.did !== did)
      if (this.activeDid === did) {
        this.activeDid = this.accounts.find(isSignedIn)?.did ?? null
      }
    },
    setActive(did: string | null) {
      this.activeDid = did
    },
    move(from: number, to: number) {
      if (to < 0 || to >= this.accounts.length) return
      const [item] = this.accounts.splice(from, 1)
      this.accounts.splice(to, 0, item)
    },
  },
  persist: {
    key: 'redocean-accounts',
    storage: localStorage,
  },
})
