import { describe, expect, it } from 'vitest'
import config from '../capacitor.config'
import { buildCsp } from '../csp.config'
import { analyticsIdFor } from '@/plugins/analytics'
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

  it('ネイティブの機能を外部のページに公開する設定を使わない', () => {
    expect(config.server?.url).toBeUndefined()
    expect(config.server?.cleartext).toBeUndefined()
    expect(config.server?.allowNavigation).toBeUndefined()
    // 外から起動できるのはランチャーの MainActivity だけ
    const exported = [...manifest.matchAll(/<(activity|service|receiver|provider)\b[^>]*android:exported="true"[^>]*>/g)]
    expect(exported).toHaveLength(1)
    expect(exported[0]![0]).toContain('android:name=".MainActivity"')
  })

  it('Google Analytics を使わない (測定 ID があっても読み込まず、CSP でも許可しない)', () => {
    expect(analyticsIdFor('android', 'G-TEST')).toBeUndefined()
    expect(analyticsIdFor('production', 'G-TEST')).toBe('G-TEST')
    expect(analyticsIdFor('production', '')).toBeUndefined()
    expect(buildCsp('android')).not.toContain('google')
    expect(buildCsp('production')).toContain('https://www.googletagmanager.com')
  })

  it('OAuth の戻り先 (独自スキーム) を受け取る (#137)', () => {
    expect(manifest).toContain('<data android:scheme="org.forza7.redocean" />')
    expect(manifest).toContain('android.intent.category.BROWSABLE')
  })

  it('通知を出す権限を持ち、使わない正確なアラームの権限は外す (#138)', () => {
    expect(manifest).toContain('android.permission.POST_NOTIFICATIONS')
    expect(manifest).toMatch(/SCHEDULE_EXACT_ALARM" tools:node="remove"/)
    // 再起動しても予約投稿の通知が残るよう、起動時の再登録は外さない (#146)
    expect(manifest).not.toMatch(/RECEIVE_BOOT_COMPLETED" tools:node="remove"/)
    expect(config.plugins?.LocalNotifications?.smallIcon).toBe('ic_stat_redocean')
  })
})
