/**
 * キーボードショートカット (#40)。
 * キーの判定 (shortcutFor) と、投稿間の移動 (focusSibling など) を分けている。
 */

export type ShortcutAction = 'next' | 'prev' | 'like' | 'reply' | 'repost' | 'open' | 'newPost' | 'search' | 'help'

/** ヘルプに並べる順番とキー */
export const SHORTCUTS: { keys: string[]; action: ShortcutAction }[] = [
  { keys: ['j'], action: 'next' },
  { keys: ['k'], action: 'prev' },
  { keys: ['l'], action: 'like' },
  { keys: ['r'], action: 'reply' },
  { keys: ['t'], action: 'repost' },
  { keys: ['o', 'Enter'], action: 'open' },
  { keys: ['n'], action: 'newPost' },
  { keys: ['/'], action: 'search' },
  { keys: ['?'], action: 'help' },
]

const KEY_TO_ACTION: Record<string, ShortcutAction> = {
  j: 'next',
  k: 'prev',
  l: 'like',
  r: 'reply',
  t: 'repost',
  o: 'open',
  n: 'newPost',
  '/': 'search',
  '?': 'help',
}

export interface KeyInfo {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  isComposing?: boolean
  repeat?: boolean
  /** 入力欄 (input・textarea・contenteditable など) で押されたか */
  editable?: boolean
  /** ダイアログやメニューが開いているか */
  overlayOpen?: boolean
  /** フォーカスが投稿 (article) そのものにあるか (Enter で開くため) */
  onPost?: boolean
}

/** 押されたキーに対応する操作。入力中・修飾キー付き・ダイアログ表示中は null */
export function shortcutFor(e: KeyInfo): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.editable || e.overlayOpen) return null
  if (e.key === 'Enter') return e.onPost ? 'open' : null
  // 押し続けたときの連続入力は移動だけ許す
  const action = KEY_TO_ACTION[e.key] ?? null
  if (e.repeat && action !== 'next' && action !== 'prev') return null
  return action
}

/** 文字を入力できる要素か */
export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || typeof el.closest !== 'function') return false
  if (el.isContentEditable) return true
  const field = el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]')
  if (!field) return false
  if (field.tagName === 'INPUT') {
    const type = (field as HTMLInputElement).type
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(type)
  }
  return true
}

/**
 * 今の位置から次 / 前の投稿の番号を決める。
 * current が -1 (どこにもフォーカスがない) のときは、画面に見えている最初の投稿 (firstVisible) を基準にする。
 */
export function siblingIndex(count: number, current: number, dir: 1 | -1, firstVisible = 0): number {
  if (count === 0) return -1
  if (current < 0) return Math.min(Math.max(firstVisible, 0), count - 1)
  return Math.min(Math.max(current + dir, 0), count - 1)
}
