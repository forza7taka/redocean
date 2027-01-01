import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildCsp } from '../csp.config'
import { isNativeMode } from '@/lib/nativeMode'
import { APP_REDIRECT_URI } from '@/lib/oauth-env'
import { analyticsIdFor } from '@/plugins/analytics'
import plist from '../ios/App/App/Info.plist?raw'
import privacy from '../ios/App/App/PrivacyInfo.xcprivacy?raw'
import project from '../ios/App/App.xcodeproj/project.pbxproj?raw'
import appDelegate from '../ios/App/App/AppDelegate.swift?raw'

const valueOf = (key: string) => new RegExp(`<key>${key}</key>\\s*<(?:string>([^<]*)<|(true|false)/)`).exec(plist)?.slice(1).find(Boolean)

describe('iOS アプリ版 (Capacitor。#270)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.doUnmock('@/lib/platform')
    vi.resetModules()
  })

  it('CAP_PLATFORM=ios のときだけ dist-ios/ を取り込む', async () => {
    vi.stubEnv('CAP_PLATFORM', 'ios')
    vi.resetModules()
    const { default: config } = await import('../capacitor.config')
    expect(config.webDir).toBe('dist-ios')
    expect(config.appId).toBe('jp.forza7.app.redocean')
  })

  it('アプリ版のビルドは android と ios だけ', () => {
    expect(['android', 'ios', 'production', 'development', 'test'].filter(isNativeMode)).toEqual(['android', 'ios'])
  })

  it('Google Analytics を使わない', () => {
    expect(analyticsIdFor('ios', 'G-TEST')).toBeUndefined()
    expect(buildCsp('ios')).toBe(buildCsp('android'))
  })

  it('OAuth の戻り先のスキームだけを受け取る', () => {
    const schemes = /<key>CFBundleURLSchemes<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(plist)![1]!
    expect([...schemes.matchAll(/<string>([^<]*)<\/string>/g)].map((m) => `${m[1]}:`)).toEqual([new URL(APP_REDIRECT_URI).protocol])
  })

  it('写真・動画を撮る、保存するときに必要な説明がある (ないとアプリが落ちる)', () => {
    for (const k of ['NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSPhotoLibraryAddUsageDescription'])
      expect(valueOf(k)).toBeTruthy()
  })

  it('平文の通信を許さず、版はビルドの設定から入れる', () => {
    expect(plist).not.toContain('NSAllowsArbitraryLoads')
    expect(valueOf('CFBundleShortVersionString')).toBe('$(MARKETING_VERSION)')
    expect(valueOf('CFBundleVersion')).toBe('$(CURRENT_PROJECT_VERSION)')
    expect(valueOf('ITSAppUsesNonExemptEncryption')).toBe('false')
  })

  it('Bundle ID とプライバシーの申告', () => {
    const ids = [...project.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1])
    expect(ids).toEqual(['jp.forza7.app.redocean', 'jp.forza7.app.redocean'])
    // 署名のチームや証明書の名前は書かない (CI の署名の段階で決まる)
    expect(project).not.toContain('DEVELOPMENT_TEAM')
    expect(privacy).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/)
    expect(project).toContain('PrivacyInfo.xcprivacy in Resources')
  })

  it('iPad でも画面いっぱいに表示する (一度公開すると外せない。#285)', () => {
    const families = [...project.matchAll(/TARGETED_DEVICE_FAMILY = ([^;]+);/g)].map((m) => m[1])
    expect(families).toEqual(['"1,2"', '"1,2"'])
    const ipad = /<key>UISupportedInterfaceOrientations~ipad<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(plist)![1]!
    expect(ipad.match(/<string>/g)).toHaveLength(4)
    expect(plist).not.toContain('UIRequiresFullScreen')
  })

  it('ログイン情報を含む WebView のデータを、バックアップに入れない', () => {
    expect(appDelegate).toContain('isExcludedFromBackup = true')
  })

  it('アプリ版の招待のリンクは、外で開けるブラウザ版の URL にする', async () => {
    vi.doMock('@/lib/platform', () => ({ IS_NATIVE_APP: true, IS_IOS_APP: true }))
    vi.resetModules()
    const { inviteUrl } = await import('@/lib/spaceShare')
    expect(new URL(inviteUrl('at:space/x')).origin).toBe('https://redocean.forza7.org')
  })

  describe('ファイルの保存', () => {
    async function load(share: (d: ShareData) => Promise<void>) {
      vi.doMock('@/lib/platform', () => ({ IS_NATIVE_APP: true, IS_IOS_APP: true }))
      vi.stubGlobal('navigator', { share })
      vi.resetModules()
      return await import('@/lib/saveFile')
    }
    const blob = new Blob(['{}'], { type: 'application/json' })

    it('共有シートにファイルを渡す', async () => {
      const share = vi.fn(async (_d: ShareData) => undefined)
      const { saveFile } = await load(share)
      expect(await saveFile(blob, 'a.json')).toBe(true)
      expect(share.mock.calls[0]![0].files![0]).toMatchObject({ name: 'a.json', type: 'application/json' })
    })

    it('閉じただけ・二重に押しただけなら失敗にせず、ほかの失敗は伝える', async () => {
      for (const name of ['AbortError', 'InvalidStateError']) {
        const { saveFile } = await load(() => Promise.reject(new DOMException('x', name)))
        await expect(saveFile(blob, 'a.json')).resolves.toBe(false)
      }
      const { saveFile } = await load(() => Promise.reject(new DOMException('x', 'NotAllowedError')))
      await expect(saveFile(blob, 'a.json')).rejects.toThrow()
    })

    it('取得したあとの保存は、すぐに共有シートを開かず、ボタンを待つ', async () => {
      const share = vi.fn(async (_d: ShareData) => undefined)
      const { pendingSave, saveFetchedFile } = await load(share)
      await saveFetchedFile(blob, 'a.mp4')
      expect(share).not.toHaveBeenCalled()
      expect(pendingSave.value).toEqual({ blob, name: 'a.mp4' })
    })
  })
})
