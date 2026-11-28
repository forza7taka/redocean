<template>
  <div class="code-block">
    <span v-if="lang" class="code-block__lang" aria-hidden="true">{{ lang }}</span>
    <pre
      class="code-block__pre"
      tabindex="0"
      role="group"
      :aria-label="lang ? $t('displayPlus.codeBlockLang', { lang }) : $t('displayPlus.codeBlock')"
    ><code
      ><HlTree v-if="nodes" :nodes="nodes" /><template v-else>{{ code }}</template></code
    ></pre>
  </div>
</template>

<script setup lang="ts">
import { defineComponent, h, onMounted, ref, watch } from 'vue'
import type { PropType, VNode } from 'vue'
import type { HlNode } from '@/lib/highlight'

const props = defineProps<{ code: string; lang: string }>()
const nodes = ref<HlNode[] | null>(null)

// v-html を使わず、文字列と span だけの木を描画する
const HlTree = defineComponent({
  props: { nodes: { type: Array as PropType<HlNode[]>, required: true } },
  setup(p) {
    const render = (list: HlNode[]): (VNode | string)[] =>
      list.map((n) => (typeof n === 'string' ? n : h('span', { class: n.cls || undefined }, render(n.children))))
    return () => render(p.nodes)
  },
})

async function run() {
  try {
    // ハイライトの処理は本文にコードがあるときだけ読み込む
    const { highlightCode } = await import('@/lib/highlight')
    nodes.value = highlightCode(props.code, props.lang)
  } catch {
    nodes.value = null
  }
}

onMounted(run)
watch(() => [props.code, props.lang], run)
</script>

<style scoped>
.code-block {
  position: relative;
  margin: 6px 0;
}

.code-block__lang {
  display: block;
  font-size: var(--font-size-12, 0.75rem);
  color: var(--dads-color-text-secondary, #595959);
  margin-bottom: 2px;
}

.code-block__pre {
  margin: 0;
  padding: 8px 12px;
  overflow-x: auto;
  max-width: 100%;
  white-space: pre;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  background: #f2f2f2;
  color: #1a1a1a;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
}

.code-block__pre:focus-visible {
  outline: 2px solid #00118f;
  outline-offset: 2px;
}

/* 色は背景 #f2f2f2 に対して 4.5:1 以上 */
.code-block__pre :deep(.hljs-comment),
.code-block__pre :deep(.hljs-quote) {
  color: #5c5c5c;
  font-style: italic;
}

.code-block__pre :deep(.hljs-keyword),
.code-block__pre :deep(.hljs-selector-tag),
.code-block__pre :deep(.hljs-literal),
.code-block__pre :deep(.hljs-doctag) {
  color: #8f0000;
}

.code-block__pre :deep(.hljs-string),
.code-block__pre :deep(.hljs-regexp),
.code-block__pre :deep(.hljs-addition) {
  color: #1b5e20;
}

.code-block__pre :deep(.hljs-number),
.code-block__pre :deep(.hljs-symbol),
.code-block__pre :deep(.hljs-variable),
.code-block__pre :deep(.hljs-template-variable) {
  color: #0d47a1;
}

.code-block__pre :deep(.hljs-title),
.code-block__pre :deep(.hljs-section),
.code-block__pre :deep(.hljs-name) {
  color: #00118f;
}

/* highlight.js のクラス名 (hljs-built_in) は変えられない */
/* stylelint-disable-next-line selector-class-pattern */
.code-block__pre :deep(.hljs-built_in),
.code-block__pre :deep(.hljs-type),
.code-block__pre :deep(.hljs-attr),
.code-block__pre :deep(.hljs-attribute),
.code-block__pre :deep(.hljs-property) {
  color: #6a1b9a;
}

.code-block__pre :deep(.hljs-meta),
.code-block__pre :deep(.hljs-deletion) {
  color: #7a4100;
}
</style>
