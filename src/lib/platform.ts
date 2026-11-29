/**
 * Android アプリ版 (Capacitor、`vite build --mode android`) か。
 * ビルド時に決まる定数なので、ブラウザ版ではアプリ版だけの処理 (と動的 import) がビルドから除かれる。
 */
export const IS_ANDROID_APP: boolean = __ANDROID_APP__
