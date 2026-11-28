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

<script setup>
import { computed } from 'vue'
import { RichText } from '@atproto/api'
import { profileRoute, safeHttpUrl } from '@/lib/uri'

const props = defineProps({
  text: { type: String, default: '' },
  facets: { type: Array, default: undefined },
  lang: { type: String, default: '' },
})

// facets のバイト位置 (UTF-8) に従って本文を分割する
const segments = computed(() => {
  const rt = new RichText({ text: props.text ?? '', facets: props.facets })
  const out = []
  for (const seg of rt.segments()) {
    if (seg.isLink()) {
      const href = safeHttpUrl(seg.link.uri)
      out.push(href ? { kind: 'link', text: seg.text, href } : { kind: 'text', text: seg.text })
    } else if (seg.isMention()) {
      out.push({ kind: 'mention', text: seg.text, did: seg.mention.did })
    } else if (seg.isTag()) {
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
