import { describe, expect, it } from 'vitest'
import loginSource from '../src/views/LoginView.vue?raw'
import { BLUESKY_GUIDELINES_URL, BLUESKY_TOS_URL } from '@/lib/legalLinks'
import ja from '@/lang/ja'
import en from '@/lang/en'

// ログイン画面の規約へのリンク (#233)
describe('ログイン画面の規約へのリンク', () => {
  it('Bluesky の公式の利用規約・コミュニティガイドラインを https で指す', () => {
    expect(BLUESKY_TOS_URL).toBe('https://bsky.social/about/support/tos')
    expect(BLUESKY_GUIDELINES_URL).toBe('https://bsky.social/about/support/community-guidelines')
  })

  it('外部のリンクは新しいタブで開き、noopener noreferrer を付ける。プライバシーポリシーはアプリ内のルート', () => {
    const src = loginSource
    for (const name of ['BLUESKY_TOS_URL', 'BLUESKY_GUIDELINES_URL']) {
      expect(src).toContain(`<a :href="${name}" target="_blank" rel="noopener noreferrer">`)
    }
    expect(src).toContain(`<router-link :to="{ name: 'privacypolicy' }">`)
  })

  it('文言に差し込む場所がある', () => {
    for (const lang of [ja, en]) {
      expect(lang.login.termsText).toContain('{tos}')
      expect(lang.login.termsText).toContain('{guidelines}')
      expect(lang.login.privacyText).toContain('{privacy}')
    }
  })
})
