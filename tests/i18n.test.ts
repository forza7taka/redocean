import { describe, expect, it } from 'vitest'
import messages from '@/lang/message'
import { LOCALE_CODES, detectLocale } from '@/lang/locales'

type Tree = { [k: string]: string | Tree }

/** 文言の木を「a.b.c → 文字列」の一覧にする */
function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out[key] = v
    else Object.assign(out, flatten(v, key))
  }
  return out
}

/** {n} {name} などの差し込み */
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

const all = messages as unknown as Record<string, Tree>
const base = flatten(all.ja)

describe('多言語の文言', () => {
  it('対応するすべての言語の文言がある', () => {
    expect(Object.keys(all).sort()).toEqual([...LOCALE_CODES].sort())
  })

  for (const code of LOCALE_CODES) {
    describe(code, () => {
      const t = flatten(all[code] ?? {})
      it('日本語と同じキーを持つ (抜け・余分がない)', () => {
        expect(Object.keys(t).sort()).toEqual(Object.keys(base).sort())
      })
      it('空の文言がない', () => {
        expect(Object.entries(t).filter(([, v]) => !v.trim())).toEqual([])
      })
      it('差し込み ({n} など) が日本語と同じ', () => {
        const wrong = Object.keys(base).filter((k) => t[k] !== undefined && placeholders(t[k]).join() !== placeholders(base[k]).join())
        expect(wrong).toEqual([])
      })
      it("@ は {'@'} と書く (vue-i18n では @ が特別な意味を持つ)", () => {
        const raw = Object.entries(t).filter(([, v]) => v.replace(/\{'@'\}/g, '').includes('@'))
        expect(raw.map(([k]) => k)).toEqual([])
      })
    })
  }
})

describe('detectLocale', () => {
  it('端末の言語から選ぶ', () => {
    expect(detectLocale(['ja-JP'])).toBe('ja')
    expect(detectLocale(['es-MX', 'en'])).toBe('es')
    expect(detectLocale(['pt-PT'])).toBe('pt-BR')
    expect(detectLocale(['pt-BR'])).toBe('pt-BR')
    expect(detectLocale(['de-AT'])).toBe('de')
    expect(detectLocale(['fr-CA'])).toBe('fr')
    expect(detectLocale(['ko-KR'])).toBe('ko')
    expect(detectLocale(['zh-CN', 'it'])).toBe('en')
    expect(detectLocale([])).toBe('en')
  })
})
