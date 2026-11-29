import { describe, expect, it } from 'vitest'
import config from '../capacitor.config'
import manifest from '../android/app/src/main/AndroidManifest.xml?raw'

describe('Android アプリ版 (Capacitor)', () => {
  it('ブラウザ版のビルド (dist/) とは別のフォルダを取り込む', () => {
    expect(config.appId).toBe('org.forza7.redocean')
    expect(config.webDir).toBe('dist-android')
    expect(config.android?.allowMixedContent).toBe(false)
  })

  it('ログイン情報を含むため、アプリのデータをバックアップの対象にしない', () => {
    expect(manifest).toContain('android:allowBackup="false"')
    expect(manifest).toContain('android:fullBackupContent="false"')
    expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"')
    expect(manifest).not.toContain('usesCleartextTraffic="true"')
  })
})
