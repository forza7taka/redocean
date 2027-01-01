import type { Router } from 'vue-router'
import { isNativeMode } from '@/lib/nativeMode'

/**
 * 使う測定 ID。アプリ版 (--mode android / ios) では、測定 ID が設定されていても使わない
 * (手元の .env に測定 ID があってもアプリに入れないため)。
 */
export function analyticsIdFor(mode: string, measurementId: string | undefined): string | undefined {
  return isNativeMode(mode) ? undefined : measurementId || undefined
}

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
  // GA4 は既定で page_location に現在の完全な URL を送るため、ルート名だけの URL で上書きする
  // (ハンドル・投稿 URI・検索語・OAuth の認可コードなどを送らない)
  const locationOf = (name: unknown) => `${window.location.origin}/${String(name ?? '')}`
  gtag('config', measurementId, {
    send_page_view: false,
    anonymize_ip: true,
    page_location: locationOf(router.currentRoute.value.name),
    page_referrer: '',
  })

  router.afterEach((to) => {
    gtag('event', 'page_view', {
      page_title: String(to.name ?? ''),
      page_location: locationOf(to.name),
      page_referrer: '',
    })
  })
}
