/// <reference types="vite/client" />

/** package.json の version (vite.config.ts の define で埋め込む) */
declare const __APP_VERSION__: string
/** アプリ版 (vite build --mode android / --mode ios) か。ビルド時に true / false に置き換わる */
declare const __NATIVE_APP__: boolean
/** iOS アプリ版 (vite build --mode ios) か。ビルド時に true / false に置き換わる */
declare const __IOS_APP__: boolean

interface ImportMetaEnv {
  readonly VITE_GA_TRACKING_ID?: string
  readonly VITE_PARSE_APP_ID?: string
  readonly VITE_PARSE_JAVASCRIPT_KEY?: string
  readonly VITE_PARSE_SERVER_URI?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  dataLayer?: unknown[]
}
