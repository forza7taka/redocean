// @vitest-environment node
import { describe, expect, it } from 'vitest'
import stylelint from 'stylelint'

/**
 * .vue の <style> を stylelint が本当に検査しているかを見張る (#263)。
 * postcss-html の下の domutils を overrides で 4 系に上げたため、htmlparser2 9 の domhandler 5 と混在している。
 * 依存を上げたときに style を抜き出せなくなると、lint は「エラー 0 件」で黙って通ってしまうので、わざと違反を入れて確かめる。
 */
describe('stylelint で .vue の style を検査する', () => {
  it('style の中の違反を見つける', async () => {
    const code = '<template><div class="a" /></template>\n<style scoped>\n.a { colr: red; }\n</style>\n'
    const result = await stylelint.lint({ code, codeFilename: 'src/__lint_probe.vue' })
    const rules = result.results.flatMap((r) => r.warnings.map((w) => w.rule))
    expect(rules).toContain('property-no-unknown')
  })

  it('違反がなければ通る', async () => {
    const code = '<template><div class="a" /></template>\n<style scoped>\n.a {\n  color: red;\n}\n</style>\n'
    const result = await stylelint.lint({ code, codeFilename: 'src/__lint_probe.vue' })
    expect(result.errored).toBe(false)
  })
})
