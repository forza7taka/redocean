import type { CapacitorConfig } from '@capacitor/cli'

// テストからも読み込むため、Node の型を画面側に持ち込まずに、使う分だけ宣言する
declare const process: { env: Record<string, string | undefined> }

/**
 * アプリ版の設定 (Capacitor)。ブラウザ版と同じソースを `npm run build:android` / `npm run build:ios` でビルドし、
 * dist-android/・dist-ios/ をアプリの WebView に入れる (iOS のときは build:ios が CAP_PLATFORM=ios を渡す)。ブラウザ版のビルド (dist/) とデプロイには影響しない。
 */
const config: CapacitorConfig = {
  // Android の applicationId、iOS の Bundle ID と同じ (議事録 62)。OAuth の戻り先のスキームは org.forza7.redocean のまま (oauth-env.ts)
  appId: 'jp.forza7.app.redocean',
  appName: 'redocean',
  webDir: process.env.CAP_PLATFORM === 'ios' ? 'dist-ios' : 'dist-android',
  android: {
    // http:// の読み込みを許さない
    allowMixedContent: false,
  },
  plugins: {
    // 通知 (#138) のアイコンと色
    LocalNotifications: {
      smallIcon: 'ic_stat_redocean',
      iconColor: '#CE0000',
    },
  },
}

export default config
