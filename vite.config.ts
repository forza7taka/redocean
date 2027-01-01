import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }
import { buildCsp, injectCsp } from './csp.config'
import { isNativeMode } from './src/lib/nativeMode'

// 本番ビルドの index.html に Content-Security-Policy を埋め込む
// (GitHub Pages ではレスポンスヘッダーを設定できないため meta 要素で指定する)
function cspPlugin(mode: string): Plugin {
  const csp = buildCsp(mode)
  return {
    name: 'redocean-csp',
    apply: 'build',
    transformIndexHtml: (html: string) => injectCsp(html, csp),
  }
}

/**
 * どこからも読み込まれないチャンクを出力しない。
 * アプリ版だけの処理 (if (__NATIVE_APP__) の中の動的 import) は、ブラウザ版では呼ばれないが、チャンクとしては
 * 出力されてしまう。そのままだと Service Worker の事前キャッシュに入り、ブラウザ版の利用者もダウンロードするため除く。
 * 判定は、エントリ (index.html) から、各チャンクのコードに書かれたファイル名をたどって届くかどうかで行う。
 * 誤って必要なチャンクを消さないよう、消すのはアプリ版だけのモジュール (Capacitor と nativeApp) だけでできたチャンクに限る。
 */
const NATIVE_ONLY_MODULE = /[\\/](node_modules[\\/]@capacitor[\\/]|src[\\/]lib[\\/]nativeApp\.ts)/
function dropUnreachableChunks(): Plugin {
  return {
    name: 'redocean-drop-unreachable-chunks',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk')
      const nameOf = (fileName: string) => fileName.split('/').pop()!
      const reachable = new Set<string>()
      const queue = chunks.filter((c) => c.isEntry).map((c) => c.fileName)
      while (queue.length) {
        const file = queue.pop()!
        if (reachable.has(file)) continue
        reachable.add(file)
        const chunk = bundle[file]
        if (chunk?.type !== 'chunk') continue
        for (const other of chunks) {
          if (!reachable.has(other.fileName) && chunk.code.includes(nameOf(other.fileName))) queue.push(other.fileName)
        }
      }
      for (const c of chunks) {
        if (reachable.has(c.fileName) || c.moduleIds.length === 0) continue
        if (c.moduleIds.every((id) => NATIVE_ONLY_MODULE.test(id))) delete bundle[c.fileName]
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: '/',
  define: {
    // 画面に出す版。CI のアプリ版では、番号付きの版やタグの版 (REDOCEAN_VERSION) を使う
    __APP_VERSION__: JSON.stringify(process.env.REDOCEAN_VERSION || pkg.version),
    // ブラウザ版では false に置き換わり、アプリ版だけの処理と動的 import がビルドから除かれる
    __NATIVE_APP__: JSON.stringify(isNativeMode(mode)),
    __IOS_APP__: JSON.stringify(mode === 'ios'),
  },
  plugins: [
    vue(),
    cspPlugin(mode),
    dropUnreachableChunks(),
    vuetify({ autoImport: true }),
    VitePWA({
      // アプリ版 (--mode android / ios) は Service Worker を使わない (古いファイルが残り、更新が反映されなくなるため)
      disable: isNativeMode(mode),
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
    // アプリ版はブラウザ版 (dist/、GitHub Pages に出す) と分ける
    outDir: isNativeMode(mode) ? `dist-${mode}` : 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'happy-dom',
    // エージェント用の作業コピー (.claude/worktrees/) と E2E は対象外
    exclude: ['**/node_modules/**', '**/dist/**', '.claude/**', 'e2e/**'],
  },
}))
