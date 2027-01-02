import { spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// 入れる側 (store_prepare.rb) のテストは fastlane/test/ にある (Ruby が要るので、GitHub の iOS の試しで動く)
const TEXTS = 'fastlane/store-texts.py'
const CHECK = 'fastlane/check-submit-key.py'
const LISTING = 'docs/app-store/listing.md'
const CONSOLE = 'docs/app-store/console-input.md'
const WORKFLOW = '.github/workflows/ios-appstore.yml'
const python = (...args) => spawnSync('python3', args, { encoding: 'utf8' })

// python3 のないビルドの環境では飛ばす (GitHub の検査と Mac では動く)
const hasPython = spawnSync('python3', ['--version']).status === 0

describe.skipIf(!hasPython)('App Store の審査の準備 (#298)', () => {
  let root
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'store-prepare-'))
    mkdirSync(join(root, 'fastlane'))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('文と画像が、決まりの字数と枚数で並ぶ', () => {
    const out = join(root, 'out')
    const r = python(TEXTS, 'app-store', '1.0.0', out)
    expect([r.status, r.stderr]).toEqual([0, ''])
    const plan = JSON.parse(readFileSync(join(out, 'plan.json'), 'utf8'))
    expect([plan.app_id, plan.version]).toEqual(['jp.forza7.app.redocean', '1.0.0'])
    expect(Object.keys(plan.version_texts)).toEqual(['ja', 'en-US'])
    for (const lang of ['ja', 'en-US']) {
      // 最初の版では「このバージョンの新機能」を入れられない
      expect(Object.keys(plan.version_texts[lang])).toEqual(['description', 'promotional_text', 'keywords', 'support_url'])
      expect(Buffer.byteLength(plan.version_texts[lang].keywords)).toBeLessThanOrEqual(100)
      expect(plan.info_texts[lang].name).toBe('redocean')
      // 端末ごとに元の名前が同じ画像も、重ならない
      expect(new Set(plan.screenshots[lang]).size).toBe(15)
      expect(plan.screenshots[lang].every((p) => existsSync(join(out, p)))).toBe(true)
      expect(readdirSync(join(out, 'images', lang))).toHaveLength(15)
    }
    expect(plan.version_texts['en-US'].support_url).toBe('https://app.forza7.jp/redocean/ios/#en')
    expect(Object.keys(plan.review)).toEqual(['notes', 'demo_account_required'])
    expect(plan.review.demo_account_required).toBe(true)
  })

  it.each([
    ['長い', LISTING, (t) => t.replace(/^\| キーワード .*multi account/m, (l) => `${l}${',long'.repeat(10)}`)],
    ['が空', LISTING, (t) => t.replace('| Unofficial client for Bluesky |', '|  |')],
    ['0 個ある', LISTING, (t) => t.replace('| サブタイトル (', '| 副題 (')],
    ['2 個ある', LISTING, (t) => t.replace(/^\| 名前 .*\n/m, (l) => l + l)],
    ['番地の形が違う', LISTING, (t) => t.replace('| サポート URL | https://app.forza7.jp/', '| サポート URL | https://example.com/')],
    ['0 個ある', CONSOLE, (t) => t.replace('### メモ (英語)', '### メモ')],
    ['6 枚ある', LISTING, (t) => t, 'iphone-69/en/08-settings.png'],
  ])('欄や画像がおかしいときは、何も作らずに止まる (%s: %s)', (why, file, change, gone) => {
    cpSync(TEXTS, join(root, TEXTS))
    cpSync('docs/app-store', join(root, 'docs/app-store'), { recursive: true })
    const before = readFileSync(file, 'utf8')
    if (gone) rmSync(join(root, 'docs/app-store/screenshots', gone))
    else expect(change(before)).not.toBe(before)
    writeFileSync(join(root, file), change(before))
    const r = python(join(root, TEXTS), 'app-store', '1.0.0', join(root, 'out'))
    expect(r.status).toBe(1)
    expect(r.stderr).toContain(why)
    expect(existsSync(join(root, 'out'))).toBe(false)
  })

  it('版の形が違う・出す先が空でないときは止まる', () => {
    for (const version of ['1.0', '', '1.0.0; echo x', 'v1.0.0', '1.0.0\n']) {
      expect(python(TEXTS, 'app-store', version, join(root, 'out')).status).toBe(1)
    }
    expect(python(TEXTS, 'app-store', '1.0.0', root).stderr).toContain('空でない')
  })

  describe('審査に出せる鍵を読む所', () => {
    const check = (file, text) => {
      cpSync(CHECK, join(root, CHECK))
      cpSync('.github', join(root, '.github'), { recursive: true })
      appendFileSync(join(root, '.github/workflows', file), `${text}\n`)
      return python(join(root, CHECK)).status === 0
    }

    it('今は、準備と提出のジョブだけ', () => {
      expect(python(CHECK).stdout).toContain('OK')
      expect(check('e2e.yml', '# 説明')).toBe(true)
    })

    it.each([
      ['e2e.yml', '      K: ${{ secrets.APPSTORE_SUBMIT_KEY_ID }}'],
      ['e2e.yml', '      K: ${{ toJSON(secrets) }}'],
      ['e2e.yml', "      K: ${{ secrets[format('{0}', 'X')] }}"],
      ['e2e.yml', '    secrets: inherit'],
      ['new.yml', 'jobs:\n  submit:\n    K: ${{ secrets.APPSTORE_SUBMIT_KEY_ID }}'],
      ['ios-appstore.yml', '  other:\n    K: ${{ secrets.APPSTORE_SUBMIT_KEY_ID }}'],
      ['ios-appstore.yml', '  "other":\n    K: ${{ secrets.APPSTORE_SUBMIT_KEY_ID }}'],
    ])('増えたら止める (%s: %s)', (file, text) => {
      expect(check(file, text)).toBe(false)
    })

    it.each([
      ['承認', '    environment: app-store\n', ''],
      ['main だけの条件', "github.ref == 'refs/heads/main' && inputs.action == 'prepare'", "inputs.action == 'prepare'"],
    ])('%sが外れたら止める', (_, from, to) => {
      cpSync(CHECK, join(root, CHECK))
      mkdirSync(join(root, '.github/workflows'), { recursive: true })
      const before = readFileSync(WORKFLOW, 'utf8')
      expect(before).toContain(from)
      writeFileSync(join(root, WORKFLOW), before.replace(from, to))
      expect(python(join(root, CHECK)).status).toBe(1)
    })
  })
})
