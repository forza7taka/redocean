import type { Router } from 'vue-router'

// Google Analytics 4 を測定 ID が設定されている場合のみ読み込む
export function installAnalytics(router: Router, measurementId: string | undefined): void {
  if (!measurementId || typeof window === 'undefined') {
    return
  }
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
  document.head.appendChild(script)

  const dataLayer = (window.dataLayer = window.dataLayer || [])
  // gtag.js は配列ではなく arguments オブジェクトそのものを期待する
  function gtag(..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments)
  }
  gtag('js', new Date())
  // 個人を特定しうる URL パラメータ (投稿 URI / ハンドル) を送らないよう page_path はルート名にする
  gtag('config', measurementId, { send_page_view: false, anonymize_ip: true })

  router.afterEach((to) => {
    gtag('event', 'page_view', {
      page_title: String(to.name ?? ''),
      page_path: `/${String(to.name ?? '')}`,
    })
  })
}
