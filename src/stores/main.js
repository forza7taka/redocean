import { defineStore } from 'pinia'

// 旧 Vuex ストアを Pinia へ移行したもの (ゲッター/アクション名は互換)
export const useMainStore = defineStore('main', {
  state: () => ({
    handle: '',
    did: '',
    accessJwt: '',
    refreshJwt: '',
    server: '',
    follows: [],
    blocks: [],
    likes: new Map(),
    reposts: new Map(),
    mutes: [],
    color: null,
    profile: null,
    translationApiKey: null,
    translationLang: null,
    handed: true,
  }),
  getters: {
    getServer: (s) => s.server,
    getHandle: (s) => s.handle,
    getDid: (s) => s.did,
    getAccessJwt: (s) => s.accessJwt,
    getRefreshJwt: (s) => s.refreshJwt,
    getColor: (s) => s.color,
    getProfile: (s) => s.profile,
    getTranslationLang: (s) => s.translationLang,
    getTranslationApiKey: (s) => s.translationApiKey,
    getHanded: (s) => s.handed,
    getFollows: (s) => s.follows,
    getBlocks: (s) => s.blocks,
    getLikes: (s) => s.likes,
    getReposts: (s) => s.reposts,
    getMutes: (s) => s.mutes,
    hasLike: (s) => (key) => s.likes.has(key),
    hasRepost: (s) => (key) => s.reposts.has(key),
  },
  actions: {
    doCreateSession(session) {
      this.did = session.did
      this.handle = session.handle
      this.accessJwt = session.accessJwt
      this.refreshJwt = session.refreshJwt
    },
    doSetColor(color) {
      this.color = color
    },
    doSetProfile(profile) {
      this.profile = profile
    },
    doSetTranslationLang(lang) {
      this.translationLang = lang
    },
    doSetTranslationApiKey(key) {
      this.translationApiKey = key
    },
    doSetHanded(handed) {
      this.handed = handed ?? true
    },
    doAddFollows(res) {
      res.follows.forEach((el) => this.follows.push(el.did))
    },
    removeFollow(did) {
      const index = this.follows.indexOf(did)
      if (index > -1) this.follows.splice(index, 1)
    },
    doAddBlocks(res) {
      res.blocks.forEach((el) => this.blocks.push(el.did))
    },
    removeBlock(did) {
      const index = this.blocks.indexOf(did)
      if (index > -1) this.blocks.splice(index, 1)
    },
    doSetServer(server) {
      this.server = server
    },
    doSetHandle(handle) {
      this.handle = handle
    },
    doAddLikes(res) {
      res.records.forEach((el) => this.likes.set(el.value.subject.uri, el.uri))
    },
    doAddLike({ key, value }) {
      this.likes.set(key, value)
    },
    doRemoveLike(key) {
      this.likes.delete(key)
    },
    doRemoveAllLikes() {
      this.likes = new Map()
    },
    doAddReposts(res) {
      res.records.forEach((el) => this.reposts.set(el.value.subject.uri, el.uri))
    },
    doAddRepost({ key, value }) {
      this.reposts.set(key, value)
    },
    doRemoveRepost(key) {
      this.reposts.delete(key)
    },
    doRemoveAllReposts() {
      this.reposts = new Map()
    },
    doAddMutes(res) {
      res.mutes.forEach((el) => this.mutes.push(el.did))
    },
    removeMute(did) {
      const index = this.mutes.indexOf(did)
      if (index > -1) this.mutes.splice(index, 1)
    },
  },
  persist: {
    storage: sessionStorage,
    pick: ['handle', 'did', 'accessJwt', 'refreshJwt', 'server', 'follows', 'blocks', 'mutes', 'color', 'profile', 'handed'],
  },
})
