<template>
  <p class="rich-text" :lang="lang || undefined">
    <template v-for="(seg, i) in segments" :key="i">
      <a v-if="seg.kind === 'link'" :href="seg.href" target="_blank" rel="noopener noreferrer nofollow ugc">{{ seg.text }}</a>
      <router-link v-else-if="seg.kind === 'mention'" :to="profileRoute(seg.did)">{{ seg.text }}</router-link>
      <router-link v-else-if="seg.kind === 'tag'" :to="{ name: 'search', query: { q: `#${seg.tag}` } }">{{ seg.text }}</router-link>
      <template v-else>{{ seg.text }}</template>
    </template>
  </p>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RichText } from '@atproto/api'
import type { AppBskyRichtextFacet } from '@atproto/api'
import { profileRoute, safeHttpUrl } from '@/lib/uri'

type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'mention'; text: string; did: string }
  | { kind: 'tag'; text: string; tag: string }

const props = withDefaults(defineProps<{ text?: string; facets?: AppBskyRichtextFacet.Main[]; lang?: string }>(), {
  text: '',
  facets: undefined,
  lang: '',
})

// facets のバイト位置 (UTF-8) に従って本文を分割する
const segments = computed<Segment[]>(() => {
  const rt = new RichText({ text: props.text ?? '', facets: props.facets })
  const out: Segment[] = []
  for (const seg of rt.segments()) {
    const href = seg.link ? safeHttpUrl(seg.link.uri) : null
    if (seg.link && href) {
      out.push({ kind: 'link', text: seg.text, href })
    } else if (seg.mention) {
      out.push({ kind: 'mention', text: seg.text, did: seg.mention.did })
    } else if (seg.tag) {
      out.push({ kind: 'tag', text: seg.text, tag: seg.tag.tag })
    } else {
      out.push({ kind: 'text', text: seg.text })
    }
  }
  return out
})
</script>

<style scoped>
.rich-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
}
</style>
