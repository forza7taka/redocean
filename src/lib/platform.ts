/**
 * アプリ版 (Capacitor) か。`vite build --mode android` と `--mode ios` のとき true。
 * ビルド時に決まる定数なので、ブラウザ版ではアプリ版だけの処理 (と動的 import) がビルドから除かれる。
 */
export const IS_NATIVE_APP: boolean = __NATIVE_APP__

/** iOS アプリ版 (`vite build --mode ios`) か。文言など、Android 版と違うところだけに使う */
export const IS_IOS_APP: boolean = __IOS_APP__
