import { defineStore } from 'pinia'

/**
 * ログイン済みアカウント (マルチアカウント) の一覧とアクティブアカウント。
 * パスワードは保持せず、@atproto/api のセッション (accessJwt / refreshJwt) のみ保存する。
 */
export const useAccountsStore = defineStore('accounts', {
  state: () => ({
    /** @type {{did: string, handle: string, service: string, displayName?: string, avatar?: string, session?: object}[]} */
    accounts: [],
    activeDid: null,
  }),
  getters: {
    active: (s) => s.accounts.find((a) => a.did === s.activeDid) ?? null,
    isLoggedIn() {
      return Boolean(this.active?.session)
    },
  },
  actions: {
    upsertAccount(account) {
      const index = this.accounts.findIndex((a) => a.did === account.did)
      if (index === -1) {
        this.accounts.push(account)
      } else {
        this.accounts[index] = { ...this.accounts[index], ...account }
      }
    },
    setSession(did, session) {
      const account = this.accounts.find((a) => a.did === did)
      if (account) {
        account.session = session
        account.handle = session.handle ?? account.handle
      }
    },
    clearSession(did) {
      const account = this.accounts.find((a) => a.did === did)
      if (account) {
        delete account.session
      }
    },
    setProfile(did, profile) {
      const account = this.accounts.find((a) => a.did === did)
      if (account) {
        account.displayName = profile.displayName
        account.avatar = profile.avatar
        account.handle = profile.handle
      }
    },
    removeAccount(did) {
      this.accounts = this.accounts.filter((a) => a.did !== did)
      if (this.activeDid === did) {
        this.activeDid = this.accounts.find((a) => a.session)?.did ?? null
      }
    },
    setActive(did) {
      this.activeDid = did
    },
    move(from, to) {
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
