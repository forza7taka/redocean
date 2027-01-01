/**
 * アプリ版 (Capacitor) のビルドの種類 (vite の mode) か。
 * ビルドの設定 (vite.config.ts・csp.config.ts) と画面側の両方から使うので、ほかのファイルを読み込まない。
 */
export function isNativeMode(mode: string): mode is 'android' | 'ios' {
  return mode === 'android' || mode === 'ios'
}
