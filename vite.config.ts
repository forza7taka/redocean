import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// 本番ビルドの index.html に Content-Security-Policy を埋め込む
// (GitHub Pages ではレスポンスヘッダーを設定できないため meta 要素で指定する)
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.googletagmanager.com https://www.google-analytics.com",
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

function cspPlugin(): Plugin {
  return {
    name: 'redocean-csp',
    apply: 'build',
    transformIndexHtml(html: string) {
      return html.replace(
        '<meta charset="utf-8">',
        `<meta charset="utf-8">\n    <meta http-equiv="Content-Security-Policy" content="${CSP}">`,
      )
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: '/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    vue(),
    cspPlugin(),
    vuetify({ autoImport: true }),
    VitePWA({
      // Android アプリ版 (--mode android) は Service Worker を使わない (古いファイルが残り、更新が反映されなくなるため)
      disable: mode === 'android',
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'img/icons/*.png'],
      manifest: false,
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,ico,png,svg}', 'assets/materialdesignicons*.woff2'],
        // 旧 Service Worker 解除用のスクリプトはキャッシュしない
        globIgnores: ['service-worker.js', 'spa-404.js', '404.html'],
        // 日本語フォントは文字範囲ごとに分割されているため、使用した分だけ実行時にキャッシュする
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('noto-sans-jp'),
            handler: 'CacheFirst',
            options: { cacheName: 'fonts', expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    extensions: ['.mjs', '.js', '.ts', '.json', '.vue'],
  },
  build: {
    // Android アプリ版はブラウザ版 (dist/、GitHub Pages に出す) と分ける
    outDir: mode === 'android' ? 'dist-android' : 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'happy-dom',
    // エージェント用の作業コピー (.claude/worktrees/) と E2E は対象外
    exclude: ['**/node_modules/**', '**/dist/**', '.claude/**', 'e2e/**'],
  },
}))
