/**
 * 本番ビルドの index.html に埋め込む Content-Security-Policy。
 * Android アプリ版 (mode === 'android') は Google Analytics を使わないため、その読み込み先を許可しない。
 */
export function buildCsp(mode: string): string {
  const analytics = mode === 'android' ? '' : ' https://www.googletagmanager.com https://www.google-analytics.com'
  return [
    "default-src 'self'",
    `script-src 'self'${analytics}`,
    // Vuetify がテーマ用の <style> と style 属性を使うため unsafe-inline が必要 (スクリプトは不可)
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "media-src 'self' https: blob:",
    "font-src 'self' data:",
    // PDS はユーザーごとに任意のホストになりうるため https: を許可する
    "connect-src 'self' https:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join('; ')
}
