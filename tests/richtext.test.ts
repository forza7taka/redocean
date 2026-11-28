import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RichTextView from '@/components/post/RichTextView.vue'
import type { AppBskyRichtextFacet } from '@atproto/api'

const encoder = new TextEncoder()
function facet(text: string, part: string, feature: { $type: string; uri: string }): AppBskyRichtextFacet.Main {
  const start = encoder.encode(text.slice(0, text.indexOf(part))).length
  return { index: { byteStart: start, byteEnd: start + encoder.encode(part).length }, features: [feature] }
}

const RouterLinkStub = { props: ['to'], template: '<a class="router-link"><slot /></a>' }

describe('RichTextView', () => {
  it('UTF-8 のバイト位置でリンクを描画し、危険なスキームはリンクにしない', () => {
    const text = '日本語 https://example.com と javascript:alert(1)'
    const facets = [
      facet(text, 'https://example.com', { $type: 'app.bsky.richtext.facet#link', uri: 'https://example.com' }),
      facet(text, 'javascript:alert(1)', { $type: 'app.bsky.richtext.facet#link', uri: 'javascript:alert(1)' }),
    ]
    const wrapper = mount(RichTextView, { props: { text, facets }, global: { stubs: { RouterLink: RouterLinkStub } } })
    const links = wrapper.findAll('a[href]')
    expect(links).toHaveLength(1)
    expect(links[0].attributes('href')).toBe('https://example.com/')
    expect(links[0].attributes('rel')).toContain('noopener')
    expect(wrapper.text()).toBe(text)
  })

  it('本文中の HTML をエスケープする', () => {
    const wrapper = mount(RichTextView, {
      props: { text: '<img src=x onerror=alert(1)>' },
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    expect(wrapper.find('img').exists()).toBe(false)
  })
})
