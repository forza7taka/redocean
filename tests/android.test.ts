import { describe, expect, it } from 'vitest'
import config from '../capacitor.config'
import { buildCsp } from '../csp.config'
import { analyticsIdFor } from '@/plugins/analytics'
import { BROWSER_ONLY_FEATURES, FEATURE_GROUPS, visibleFeatureGroups } from '@/stores/settings'
import manifest from '../android/app/src/main/AndroidManifest.xml?raw'

describe('Android アプリ版 (Capacitor)', () => {
  it('ブラウザ版のビルド (dist/) とは別のフォルダを取り込む', () => {
    // パッケージ名は jp.forza7.app.redocean (議事録 62)。OAuth の戻り先のスキームは org.forza7.redocean のまま
    expect(config.appId).toBe('jp.forza7.app.redocean')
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

  it('アプリ版で隠す機能は、設定の一覧にある機能だけ (#147)', () => {
    const all = FEATURE_GROUPS.flatMap((g) => g.keys)
    for (const k of BROWSER_ONLY_FEATURES) expect(all).toContain(k)
  })

  it('アプリ版の設定の一覧では intentLinks を出さず、ブラウザ版では出す。空のまとまりは出さない (#147)', () => {
    const keysOf = (app: boolean) => visibleFeatureGroups(FEATURE_GROUPS, app).flatMap((g) => g.keys)
    expect(keysOf(true)).not.toContain('intentLinks')
    expect(keysOf(false)).toContain('intentLinks')
    expect(keysOf(false)).toHaveLength(FEATURE_GROUPS.flatMap((g) => g.keys).length)
    const onlyBrowser = [{ label: 'x', keys: ['intentLinks' as const] }]
    expect(visibleFeatureGroups(onlyBrowser, true)).toEqual([])
  })
})
