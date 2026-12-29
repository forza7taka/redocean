<template>
  <component :is="hasBlock ? 'div' : 'p'" class="rich-text" :lang="lang || undefined">
    <template v-for="(seg, i) in segments" :key="i">
      <a v-if="seg.kind === 'link'" :href="seg.href" target="_blank" rel="noopener noreferrer nofollow ugc">{{ seg.text }}</a>
      <router-link v-else-if="seg.kind === 'mention'" :to="profileRoute(seg.did)">{{ seg.text }}</router-link>
      <HashtagMenu v-else-if="seg.kind === 'tag' && seg.menuTag" :tag="seg.menuTag" :text="seg.text" />
      <router-link v-else-if="seg.kind === 'tag'" :to="{ name: 'search', query: { q: `#${seg.tag}` } }">{{ seg.text }}</router-link>
      <code v-else-if="seg.kind === 'inline'" class="rich-text__code">{{ seg.text }}</code>
      <CodeBlock v-else-if="seg.kind === 'block'" :code="seg.code" :lang="seg.lang" />
      <template v-else>{{ seg.text }}</template>
    </template>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RichText } from '@atproto/api'
import type { AppBskyRichtextFacet } from '@atproto/api'
import CodeBlock from './CodeBlock.vue'
import HashtagMenu from './HashtagMenu.vue'
import { profileRoute, safeHttpUrl } from '@/lib/uri'
import { mayContainCode, splitCode } from '@/lib/codeBlocks'
import { menuTagOf } from '@/lib/hashtag'
import { useSettingsStore } from '@/stores/settings'

type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'mention'; text: string; did: string }
  /** menuTag: ハッシュタグのメニューを出すときの、確かめたタグ (#249)。出さないときは null */
  | { kind: 'tag'; text: string; tag: string; menuTag: string | null }
  | { kind: 'inline'; text: string }
  | { kind: 'block'; code: string; lang: string }

const props = withDefaults(defineProps<{ text?: string; facets?: AppBskyRichtextFacet.Main[]; lang?: string }>(), {
  text: '',
  facets: undefined,
  lang: '',
})
const settings = useSettingsStore()

// facets のバイト位置 (UTF-8) に従って本文を分割する
const facetSegments = computed<Segment[]>(() => {
  const rt = new RichText({ text: props.text ?? '', facets: props.facets })
  const out: Segment[] = []
  // ハッシュタグのメニュー (#249)。オフのときは、これまでどおりタグの検索へ移るだけ
  const tagMenuOn = settings.features.hashtagMenu
  for (const seg of rt.segments()) {
    const href = seg.link ? safeHttpUrl(seg.link.uri) : null
    if (seg.link && href) {
      out.push({ kind: 'link', text: seg.text, href })
    } else if (seg.mention) {
      out.push({ kind: 'mention', text: seg.text, did: seg.mention.did })
    } else if (seg.tag) {
      out.push({ kind: 'tag', text: seg.text, tag: seg.tag.tag, menuTag: tagMenuOn ? menuTagOf(seg.text, seg.tag.tag) : null })
    } else {
      out.push({ kind: 'text', text: seg.text })
    }
  }
  return out
})

// コード (``` と `) は facets の付いていない部分だけで探す (#42)
const segments = computed<Segment[]>(() => {
  const list = facetSegments.value
  if (!settings.features.codeHighlight || !mayContainCode(props.text ?? '')) return list
  const pieces = list.map((s) => ({ text: 'text' in s ? s.text : '', plain: s.kind === 'text' }))
  return splitCode(pieces).map((o): Segment => (o.kind === 'piece' ? list[o.index]! : o))
})
const hasBlock = computed(() => segments.value.some((s) => s.kind === 'block'))
</script>

<style scoped>
.rich-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
}

.rich-text__code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.9em;
  padding: 0 4px;
  background: #f2f2f2;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
}
</style>
