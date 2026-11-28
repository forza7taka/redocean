<template>
  <div class="emoji-suggest" :class="`emoji-suggest--${placement}`">
    <div v-if="open" :id="listId" role="listbox" :aria-label="$t('emojiPicker.listLabel')" class="emoji-suggest__list">
      <div
        v-for="(e, i) in results"
        :id="`${listId}-${i}`"
        :key="e.emoji"
        role="option"
        :aria-selected="i === active"
        class="emoji-suggest__option"
        :class="{ 'emoji-suggest__option--active': i === active }"
        @pointerdown.prevent
        @mousedown.prevent
        @mouseenter="active = i"
        @click="choose(i)"
      >
        <span class="emoji-suggest__emoji" aria-hidden="true">{{ e.emoji }}</span>
        <span class="emoji-suggest__name">
          <span v-if="e.shortcodes.length" class="emoji-suggest__code">:{{ e.shortcodes[0] }}:</span>
          <span v-if="showLabel || !e.shortcodes.length" class="emoji-suggest__label">{{ e.label }}</span>
          <span class="sr-only">{{ e.emoji }}</span>
        </span>
      </div>
    </div>
    <span class="sr-only" role="status" aria-live="polite">{{ status }}</span>
  </div>
</template>

<script setup lang="ts">
// 入力欄で「:検索語」を打つと絵文字の候補を出す (#73)。
// 入力欄 (textarea) は親が描くので、id で探してイベントと ARIA 属性を付ける。
// textarea には role="combobox" を付けられないため、textbox のまま aria-autocomplete / aria-controls /
// aria-activedescendant で候補一覧 (listbox) とつなぐ
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { EMOJI_SUGGEST_LIMIT, findEmojiTrigger, loadEmojiIndex, replaceEmojiTrigger, searchEmoji } from '@/lib/emoji'
import type { EmojiEntry, EmojiTrigger } from '@/lib/emoji'

const props = withDefaults(
  defineProps<{
    /** 入力欄 (textarea) の id */
    inputId: string
    /** 候補を入力欄の下に出すか上に出すか (DM は画面の下に入力欄があるので上) */
    placement?: 'below' | 'above'
    /** 候補の最大件数 (一覧は中でスクロールさせず、すべて見えるようにする) */
    limit?: number
  }>(),
  { placement: 'below', limit: EMOJI_SUGGEST_LIMIT },
)
const text = defineModel<string>({ required: true })

const { t, locale } = useI18n()
const listId = useId()
const showLabel = computed(() => locale.value === 'ja')

const index = ref<EmojiEntry[] | null>(null)
const trigger = ref<EmojiTrigger | null>(null)
const results = ref<EmojiEntry[]>([])
const active = ref(0)
const open = computed(() => results.value.length > 0)
const status = ref('')

let el: HTMLTextAreaElement | null = null
let composing = false

function close() {
  trigger.value = null
  results.value = []
  active.value = 0
  status.value = ''
  syncAria()
}

function syncAria() {
  if (!el) return
  if (open.value) {
    el.setAttribute('aria-controls', listId)
    el.setAttribute('aria-activedescendant', `${listId}-${active.value}`)
  } else {
    el.removeAttribute('aria-controls')
    el.removeAttribute('aria-activedescendant')
  }
}

/** 本文とカーソル位置から候補を出し直す。allowOpen が false のときは、開いている一覧の更新・閉じるだけ */
async function update(allowOpen: boolean) {
  if (!el || composing) return
  if (!allowOpen && !open.value) return
  const found = el.selectionStart === el.selectionEnd ? findEmojiTrigger(el.value, el.selectionStart) : null
  if (!found) return close()
  // 最初に「:」を打った時点でデータを読み込み始める
  if (!index.value) {
    try {
      index.value = await loadEmojiIndex()
    } catch {
      return close()
    }
    // 読み込みの間に入力が進んでいたら、そのときの内容で出し直す
    if (!el) return
    return update(allowOpen)
  }
  if (!found.query) return close()
  const prev = trigger.value
  const list = searchEmoji(index.value, found.query, props.limit)
  trigger.value = found
  results.value = list
  if (!prev || prev.start !== found.start || prev.query !== found.query) active.value = 0
  if (active.value >= list.length) active.value = 0
  status.value = list.length ? t('emojiPicker.count', { n: list.length }) : ''
  syncAria()
}

async function choose(i: number) {
  const e = results.value[i]
  const tr = trigger.value
  if (!e || !tr || !el) return
  const target = el
  const next = replaceEmojiTrigger(text.value, tr, e.emoji)
  text.value = next.text
  close()
  status.value = t('emojiPicker.inserted', { name: showLabel.value || !e.shortcodes.length ? e.label : e.shortcodes[0] })
  await nextTick()
  target.focus()
  target.setSelectionRange(next.caret, next.caret)
}

function move(delta: number) {
  const n = results.value.length
  active.value = (active.value + delta + n) % n
  syncAria()
  document.getElementById(`${listId}-${active.value}`)?.scrollIntoView({ block: 'nearest' })
}

// 親の keydown (Ctrl+Enter で送信・DM の Enter で送信) より先に受け取るため、
// textarea の親要素で capture して、使ったキーはそこで止める
function onKeydown(e: KeyboardEvent) {
  if (e.target !== el || !open.value) return
  // 日本語入力の変換中は何もしない (Enter は変換の確定に使う)
  if (e.isComposing || composing || e.keyCode === 229) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  let handled = true
  if (e.key === 'ArrowDown') move(1)
  else if (e.key === 'ArrowUp') move(-1)
  else if (e.key === 'Enter' || e.key === 'Tab') {
    if (e.shiftKey) handled = false
    else choose(active.value)
  } else if (e.key === 'Escape') close()
  else handled = false
  if (handled) {
    e.preventDefault()
    e.stopPropagation()
  }
}

const onInput = (e: Event) => {
  if ((e as InputEvent).isComposing) return
  update(true)
}
const onCompositionStart = () => {
  composing = true
}
const onCompositionEnd = () => {
  composing = false
  update(true)
}
const onCaretMove = () => update(false)
const onBlur = () => close()

let root: HTMLElement | null = null

onMounted(() => {
  el = document.getElementById(props.inputId) as HTMLTextAreaElement | null
  if (!el) return
  el.setAttribute('aria-autocomplete', 'list')
  root = el.parentElement
  root?.addEventListener('keydown', onKeydown, true)
  el.addEventListener('input', onInput)
  el.addEventListener('compositionstart', onCompositionStart)
  el.addEventListener('compositionend', onCompositionEnd)
  el.addEventListener('keyup', onCaretMove)
  el.addEventListener('click', onCaretMove)
  el.addEventListener('blur', onBlur)
})

onBeforeUnmount(() => {
  root?.removeEventListener('keydown', onKeydown, true)
  if (!el) return
  el.removeEventListener('input', onInput)
  el.removeEventListener('compositionstart', onCompositionStart)
  el.removeEventListener('compositionend', onCompositionEnd)
  el.removeEventListener('keyup', onCaretMove)
  el.removeEventListener('click', onCaretMove)
  el.removeEventListener('blur', onBlur)
  el.removeAttribute('aria-autocomplete')
  el.removeAttribute('aria-controls')
  el.removeAttribute('aria-activedescendant')
  el = null
})
</script>

<style scoped>
.emoji-suggest {
  position: relative;
}

/* 上に出すとき (DM) は、親 (入力欄の帯) を基準に一覧を置く。この要素自体は場所を取らない */
.emoji-suggest--above {
  display: contents;
}

.emoji-suggest__list {
  padding: 4px 0;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  border: 1px solid var(--dads-border);
  border-radius: 8px;
  box-shadow: 0 2px 8px rgb(0 0 0 / 16%);
}

.emoji-suggest--below .emoji-suggest__list {
  margin-top: 4px;
}

.emoji-suggest--above .emoji-suggest__list {
  position: absolute;
  bottom: 100%;
  left: 0;
  right: 0;
  z-index: 5;
  margin-bottom: 4px;
}

.emoji-suggest__option {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 40px;
  padding: 4px 12px;
  cursor: pointer;
}

.emoji-suggest__option--active {
  background: var(--dads-key-bg);
  color: var(--dads-text);
  box-shadow: inset 4px 0 0 var(--dads-key);
}

.emoji-suggest__emoji {
  flex: none;
  font-size: 1.5rem;
  line-height: 1;
}

.emoji-suggest__name {
  display: flex;
  flex-wrap: wrap;
  gap: 0 8px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.emoji-suggest__code {
  font-family: ui-monospace, monospace;
  font-size: var(--font-size-14);
}

.emoji-suggest__label {
  font-size: var(--font-size-14);
  color: var(--dads-text-sub);
}
</style>
