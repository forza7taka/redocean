import { describe, expect, it } from 'vitest'
import { buildCsp, injectCsp } from '../csp.config'
import indexHtml from '../index.html?raw'

describe('CSP の埋め込み (#139)', () => {
  it('実際の index.html に CSP の meta 要素を入れる (Prettier の書き方 <meta charset="utf-8" /> でも入る)', () => {
    const html = injectCsp(indexHtml, buildCsp('production'))
    expect(html).toContain('<meta http-equiv="Content-Security-Policy" content="default-src \'self\'')
    // charset の直後 (ほかの要素より前) に入る
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'))
  })

  it('書き方の違う charset でも入る', () => {
    for (const meta of ['<meta charset="utf-8">', '<meta charset="UTF-8" />', "<meta charset='utf-8'/>"]) {
      expect(injectCsp(`<head>${meta}</head>`, 'x')).toContain('<meta http-equiv="Content-Security-Policy" content="x" />')
    }
  })

  it('入れる場所がなければ、CSP のないまま公開しないようビルドを失敗させる', () => {
    expect(() => injectCsp('<head></head>', 'x')).toThrow()
  })
})
