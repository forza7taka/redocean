import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Android アプリ版の設定 (Capacitor)。ブラウザ版と同じソースを `npm run build:android` でビルドし、
 * dist-android/ を Android の WebView に入れる。ブラウザ版のビルド (dist/) とデプロイには影響しない。
 */
const config: CapacitorConfig = {
  // Android の applicationId と同じ (議事録 62)。OAuth の戻り先のスキームは org.forza7.redocean のまま (oauth-env.ts)
  appId: 'jp.forza7.app.redocean',
  appName: 'redocean',
  webDir: 'dist-android',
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
