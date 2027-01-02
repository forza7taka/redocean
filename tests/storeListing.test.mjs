import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const LISTING = 'docs/play-store/listing.md'
let root
const make = (script) => spawnSync('python3', [script, 'play', join(root, 'out')], { encoding: 'utf8' })
const read = (path) => readFileSync(join(root, 'out', path), 'utf8').trim()

// python3 のないビルドの環境では飛ばす (GitHub の検査と Mac では動く)
const hasPython = spawnSync('python3', ['--version']).status === 0

describe.skipIf(!hasPython)('store-listing/make (Google Play の掲載の文と画像を並べる)', () => {
  beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'store-listing-'))))
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('listing.md の文と用意済みの画像が、決まりの字数と枚数で並ぶ', () => {
    const r = make('store-listing/make')
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
    for (const lang of ['ja-JP', 'en-US']) {
      expect(read(`${lang}/title.txt`)).toBe('redocean')
      expect([...read(`${lang}/short_description.txt`)].length).toBeLessThanOrEqual(80)
      expect([...read(`${lang}/full_description.txt`)].length).toBeLessThanOrEqual(4000)
      const counts = ['icon', 'featureGraphic', 'phoneScreenshots', 'sevenInchScreenshots', 'tenInchScreenshots'].map(
        (k) => readdirSync(join(root, 'out', lang, 'images', k)).length,
      )
      expect(counts).toEqual([1, 1, 7, 8, 8])
    }
  })

  it('欄が見つからないときは止まる', () => {
    mkdirSync(join(root, 'store-listing'))
    mkdirSync(join(root, 'docs/play-store'), { recursive: true })
    cpSync('store-listing/make', join(root, 'store-listing/make'))
    writeFileSync(join(root, LISTING), readFileSync(LISTING, 'utf8').replace('## 短い説明', '## 短い紹介'))
    const r = make(join(root, 'store-listing/make'))
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('短い説明')
    expect(existsSync(join(root, 'out'))).toBe(false)
  })
})
