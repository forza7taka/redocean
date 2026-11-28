// 旧バージョン (Vue CLI PWA, 〜0.1.x) の Service Worker を解除するためのスクリプト。
//
// 旧版は /service-worker.js を登録し、古い index.html と JS をキャッシュから配信し続ける。
// ブラウザが旧 Service Worker の更新確認でこのファイルを取得すると、
// キャッシュを削除して自身の登録を解除し、開いているページを再読み込みする。
// 再読み込み後は新しいアプリが /sw.js (vite-plugin-pwa) を登録する。
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
      await self.registration.unregister()
      const windows = await self.clients.matchAll({ type: 'window' })
      await Promise.all(windows.map((client) => client.navigate(client.url).catch(() => undefined)))
    })(),
  )
})
