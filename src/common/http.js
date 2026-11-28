import axios from 'axios'
import urlJoin from 'url-join'
import { useMainStore } from '@/stores/main'

// XRPC リクエストにだけ認証ヘッダーを付与する
axios.interceptors.request.use((config) => {
  const store = useMainStore()
  if (!store.server || !config.url?.startsWith(urlJoin(store.server, 'xrpc'))) {
    return config
  }
  const refreshUrl = urlJoin(store.server, 'xrpc', 'com.atproto.server.refreshSession')
  const token = config.url === refreshUrl ? store.refreshJwt : store.accessJwt
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})
