import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { getNote, MAX_NOTE_LENGTH, normalizeNote, withNote } from '@/lib/profileNotes'
import { buildSyncedSettings } from '@/lib/settingsSync'
import { useSettingsStore } from '@/stores/settings'

const ME = 'did:plc:me'
const OTHER = 'did:plc:other'

describe('プロフィールへの自分用メモ', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('アカウントごとに保存し、空にすると消える', () => {
    let notes = withNote({}, ME, OTHER, '  大学の友人  ')
    expect(getNote(notes, ME, OTHER)).toBe('大学の友人')
    expect(getNote(notes, 'did:plc:sub', OTHER)).toBe('')
    expect(getNote(notes, null, OTHER)).toBe('')
    notes = withNote(notes, ME, OTHER, '   ')
    expect(notes).toEqual({})
  })

  it('長すぎるメモは切る (絵文字を途中で切らない)', () => {
    expect([...normalizeNote('😀'.repeat(MAX_NOTE_LENGTH + 5))]).toHaveLength(MAX_NOTE_LENGTH)
  })

  it('メモは設定の同期 (公開レコード) とファイルの書き出しに含めない', () => {
    const settings = useSettingsStore()
    settings.setProfileNote(ME, OTHER, '秘密のメモ')
    expect(getNote(settings.profileNotes, ME, OTHER)).toBe('秘密のメモ')
    const data = JSON.stringify(buildSyncedSettings(ME))
    expect(data).not.toContain('秘密のメモ')
    expect(data).not.toContain(OTHER)
  })
})
