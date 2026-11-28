<template>
  <v-dialog v-model="helpOpen" max-width="480" scrollable>
    <v-card>
      <v-card-title class="shortcuts__title">
        <h2>{{ $t('displayPlus.shortcuts.title') }}</h2>
        <v-btn icon="mdi-close" variant="text" size="small" :aria-label="$t('displayPlus.shortcuts.close')" @click="helpOpen = false" />
      </v-card-title>
      <v-card-text>
        <p class="text-body-small text-medium-emphasis mb-3">{{ $t('displayPlus.shortcuts.intro') }}</p>
        <table class="shortcuts__table">
          <thead>
            <tr>
              <th scope="col">{{ $t('displayPlus.shortcuts.key') }}</th>
              <th scope="col">{{ $t('displayPlus.shortcuts.action') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in SHORTCUTS" :key="s.action">
              <td>
                <template v-for="(k, i) in s.keys" :key="k"
                  ><span v-if="i > 0"> / </span><kbd class="shortcuts__key">{{ k }}</kbd></template
                >
              </td>
              <td>{{ $t(`displayPlus.shortcuts.${s.action}`) }}</td>
            </tr>
          </tbody>
        </table>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { isEditableTarget, shortcutFor, SHORTCUTS, siblingIndex } from '@/lib/shortcuts'
import type { ShortcutAction } from '@/lib/shortcuts'

const route = useRoute()
const router = useRouter()
const helpOpen = ref(false)

const POST = '#main article.post-item'
/** ヘッダーに隠れない位置 (アプリバー + ホームのタブなど上に固定された部分 + 余白) */
const TOP_OFFSET = 112

function visiblePosts(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(POST)].filter((el) => el.offsetParent !== null)
}

function currentPost(): HTMLElement | null {
  const active = document.activeElement
  return active instanceof HTMLElement ? active.closest<HTMLElement>(POST) : null
}

/** 投稿へフォーカスを移し、見える位置までスクロールする */
function focusPost(el: HTMLElement) {
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
  el.focus({ preventScroll: true })
  const top = el.getBoundingClientRect().top + window.scrollY - TOP_OFFSET
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: Math.max(top, 0), behavior: reduce ? 'auto' : 'smooth' })
}

function move(dir: 1 | -1) {
  const posts = visiblePosts()
  const current = currentPost()
  const firstVisible = posts.findIndex((p) => p.getBoundingClientRect().bottom > TOP_OFFSET)
  const i = siblingIndex(posts.length, current ? posts.indexOf(current) : -1, dir, firstVisible)
  const target = posts[i]
  if (target) focusPost(target)
}

/** 今の投稿の中のボタン (data-shortcut) を押す */
function press(name: string): boolean {
  const btn = currentPost()?.querySelector<HTMLElement>(`[data-shortcut="${name}"]`)
  if (!btn || btn.matches('[disabled], .v-btn--disabled')) return false
  btn.click()
  return true
}

async function focusSearch() {
  if (route.name !== 'search') await router.push({ name: 'search' })
  await nextTick()
  document.querySelector<HTMLInputElement>('#main form[role="search"] input')?.focus()
}

function run(action: ShortcutAction): boolean {
  switch (action) {
    case 'next':
      move(1)
      return true
    case 'prev':
      move(-1)
      return true
    case 'like':
      return press('like')
    case 'reply':
      return press('reply')
    case 'repost':
      return press('repost')
    case 'open': {
      const link = currentPost()?.querySelector<HTMLElement>('.post-item__time')
      link?.click()
      return Boolean(link)
    }
    case 'newPost':
      router.push({ name: 'post' })
      return true
    case 'search':
      focusSearch()
      return true
    case 'help':
      helpOpen.value = true
      return true
  }
}

useEventListener(document, 'keydown', (e: KeyboardEvent) => {
  if (e.defaultPrevented) return
  const action = shortcutFor({
    key: e.key,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    altKey: e.altKey,
    isComposing: e.isComposing,
    repeat: e.repeat,
    editable: isEditableTarget(e.target),
    // ダイアログ・メニューの表示中は使わない (通知のトーストは除く)
    overlayOpen: Boolean(document.querySelector('.v-overlay--active:not(.v-snackbar)')),
    onPost: e.target instanceof HTMLElement && e.target.matches(POST),
  })
  if (action && run(action)) e.preventDefault()
})
</script>

<style scoped>
.shortcuts__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.shortcuts__title h2 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5;
  white-space: normal;
}

.shortcuts__table {
  width: 100%;
  border-collapse: collapse;
}

.shortcuts__table th,
.shortcuts__table td {
  text-align: left;
  padding: 6px 8px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
  vertical-align: top;
}

.shortcuts__table td:first-child {
  white-space: nowrap;
}

.shortcuts__key {
  display: inline-block;
  min-width: 1.75em;
  padding: 0 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  text-align: center;
  border: 1px solid #949494;
  border-bottom-width: 2px;
  border-radius: 4px;
  background: #f2f2f2;
  color: #1a1a1a;
}
</style>

<style>
/* j / k で選んだ投稿を分かるようにする */
#main article.post-item:focus-visible {
  outline: 3px solid #00118f;
  outline-offset: -3px;
}
</style>
