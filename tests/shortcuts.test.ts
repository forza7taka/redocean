// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { isEditableTarget, shortcutFor, SHORTCUTS, siblingIndex } from '@/lib/shortcuts'
import messages from '@/lang/message'

describe('キーボードショートカット', () => {
  it('キーに対応する操作を返す', () => {
    expect(shortcutFor({ key: 'j' })).toBe('next')
    expect(shortcutFor({ key: 'k' })).toBe('prev')
    expect(shortcutFor({ key: 'l' })).toBe('like')
    expect(shortcutFor({ key: 'r' })).toBe('reply')
    expect(shortcutFor({ key: 't' })).toBe('repost')
    expect(shortcutFor({ key: 'n' })).toBe('newPost')
    expect(shortcutFor({ key: '/' })).toBe('search')
    expect(shortcutFor({ key: '?' })).toBe('help')
    expect(shortcutFor({ key: 'x' })).toBeNull()
    // 大文字 (Shift + j など) は使わない
    expect(shortcutFor({ key: 'J' })).toBeNull()
  })

  it('入力中・修飾キー付き・IME の変換中・ダイアログ表示中は使わない', () => {
    expect(shortcutFor({ key: 'j', editable: true })).toBeNull()
    expect(shortcutFor({ key: 'l', ctrlKey: true })).toBeNull()
    expect(shortcutFor({ key: 'l', metaKey: true })).toBeNull()
    expect(shortcutFor({ key: 'n', altKey: true })).toBeNull()
    expect(shortcutFor({ key: 'j', isComposing: true })).toBeNull()
    expect(shortcutFor({ key: 'j', overlayOpen: true })).toBeNull()
  })

  it('押し続けたときは移動だけ繰り返す。Enter は投稿にフォーカスがあるときだけ開く', () => {
    expect(shortcutFor({ key: 'j', repeat: true })).toBe('next')
    expect(shortcutFor({ key: 'l', repeat: true })).toBeNull()
    expect(shortcutFor({ key: 'Enter' })).toBeNull()
    expect(shortcutFor({ key: 'Enter', onPost: true })).toBe('open')
  })

  it('文字を入力できる要素を判定する', () => {
    document.body.innerHTML = `
      <input id="text" type="text"><input id="check" type="checkbox">
      <textarea id="area"></textarea><div id="ce" contenteditable="true"><span id="inner">x</span></div>
      <button id="btn">b</button>`
    const $ = (id: string) => document.getElementById(id)
    expect(isEditableTarget($('text'))).toBe(true)
    expect(isEditableTarget($('area'))).toBe(true)
    expect(isEditableTarget($('inner'))).toBe(true)
    expect(isEditableTarget($('check'))).toBe(false)
    expect(isEditableTarget($('btn'))).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })

  it('次 / 前の投稿の位置 (端では止まる)', () => {
    expect(siblingIndex(0, -1, 1)).toBe(-1)
    expect(siblingIndex(5, -1, 1, 2)).toBe(2)
    expect(siblingIndex(5, 2, 1)).toBe(3)
    expect(siblingIndex(5, 4, 1)).toBe(4)
    expect(siblingIndex(5, 0, -1)).toBe(0)
  })

  it('ヘルプのすべての操作に文言がある', () => {
    for (const lang of ['ja', 'en'] as const) {
      const s = (messages[lang] as unknown as { displayPlus: { shortcuts: Record<string, string> } }).displayPlus.shortcuts
      for (const { action } of SHORTCUTS) expect(s[action], `${lang}.${action}`).toBeTruthy()
    }
  })
})
