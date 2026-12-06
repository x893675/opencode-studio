import { beforeEach, describe, expect, it } from 'vitest'
import {
  KeybindingStore,
  exportKeybindingBackup,
  formatKeybinding,
  importKeybindingBackup,
  keyEventToString,
  keybindingStore,
  matchesKeybinding,
  normalizeKeybindingString,
  parseKeybinding,
} from './keybindingStore'

function keyboardEvent(key: string, init: KeyboardEventInit = {}) {
  return new KeyboardEvent('keydown', { key, ...init })
}

describe('keybinding DSL', () => {
  it('expands Leader to meta on macOS', () => {
    expect(parseKeybinding('Leader+Shift+P', 'macos')).toEqual({
      key: 'p',
      code: 'KeyP',
      ctrl: false,
      alt: false,
      shift: true,
      meta: true,
      leader: true,
    })
  })

  it('expands Leader to ctrl on Windows / Linux', () => {
    expect(parseKeybinding('Leader+Shift+P', 'windows')).toMatchObject({ ctrl: true, meta: false, shift: true })
    expect(parseKeybinding('Leader+Shift+P', 'linux')).toMatchObject({ ctrl: true, meta: false })
  })

  it('keeps an explicit Ctrl on macOS as physical control', () => {
    expect(parseKeybinding('Leader+Ctrl+K', 'macos')).toMatchObject({ meta: true, ctrl: true })
  })

  it('treats empty / null defaults as unset', () => {
    expect(parseKeybinding('', 'macos').key).toBe('')
    expect(matchesKeybinding(keyboardEvent('a', { metaKey: true }), '', 'macos')).toBe(false)
  })

  it('maps symbol keys to their physical code', () => {
    expect(parseKeybinding('Leader+Shift+[', 'macos').code).toBe('BracketLeft')
    expect(parseKeybinding('Leader+,', 'macos').code).toBe('Comma')
    expect(parseKeybinding('Leader+ArrowUp', 'macos').code).toBeUndefined()
  })
})

describe('keybinding formatting', () => {
  it('renders macOS glyphs in the Apple order', () => {
    expect(formatKeybinding(parseKeybinding('Leader+Alt+Shift+K', 'macos'), 'macos')).toBe('⌥ + ⇧ + ⌘ + K')
    expect(formatKeybinding(parseKeybinding('Leader+Shift+P', 'macos'), 'macos')).toBe('⇧ + ⌘ + P')
  })

  it('renders Windows text keys', () => {
    expect(formatKeybinding(parseKeybinding('Leader+Shift+P', 'windows'), 'windows')).toBe('Ctrl + Shift + P')
    expect(formatKeybinding(parseKeybinding('Leader+Alt+ArrowRight', 'windows'), 'windows')).toBe('Ctrl + Alt + →')
  })

  it('normalizes recorded keys back to Leader', () => {
    expect(keyEventToString(keyboardEvent('k', { metaKey: true, shiftKey: true }), 'macos')).toBe('Leader+Shift+K')
    expect(keyEventToString(keyboardEvent('k', { ctrlKey: true, shiftKey: true }), 'windows')).toBe('Leader+Shift+K')
    expect(keyEventToString(keyboardEvent('k', { ctrlKey: true }), 'macos')).toBe('Ctrl+K')
  })
})

describe('keybinding matching', () => {
  it('matches Shift+symbol by physical code (US layout reports "{")', () => {
    const event = keyboardEvent('{', { code: 'BracketLeft', metaKey: true, shiftKey: true })
    expect(matchesKeybinding(event, 'Leader+Shift+[', 'macos')).toBe(true)
    expect(matchesKeybinding(event, 'Leader+[', 'macos')).toBe(false)
  })

  it('matches Option+letter although macOS composes a character', () => {
    const event = keyboardEvent('∫', { code: 'KeyB', metaKey: true, altKey: true })
    expect(matchesKeybinding(event, 'Leader+Alt+B', 'macos')).toBe(true)
  })

  it('falls back to e.key when e.code is missing', () => {
    const event = keyboardEvent('p', { metaKey: true, shiftKey: true })
    expect(matchesKeybinding(event, 'Leader+Shift+P', 'macos')).toBe(true)
  })

  it('requires exact modifiers', () => {
    const event = keyboardEvent('p', { code: 'KeyP', metaKey: true })
    expect(matchesKeybinding(event, 'Leader+Shift+P', 'macos')).toBe(false)
  })

  it('normalizes Leader and explicit modifiers consistently', () => {
    expect(normalizeKeybindingString('Leader+K', 'macos')).toBe(normalizeKeybindingString('Meta+K', 'macos'))
    expect(normalizeKeybindingString('Leader+K', 'windows')).toBe(normalizeKeybindingString('Ctrl+K', 'windows'))
  })
})

describe('keybinding store defaults', () => {
  let store: KeybindingStore

  beforeEach(() => {
    localStorage.clear()
    store = new KeybindingStore('macos')
  })

  it('uses a Leader default for the command palette', () => {
    expect(store.getKey('commandPalette')).toBe('Leader+Shift+P')
  })

  it('uses platform-specific terminal copy / paste', () => {
    expect(store.getKey('terminal.copySelection')).toBe('Leader+C')
    expect(store.getKey('terminal.copySelection', 'windows')).toBe('Ctrl+Shift+C')
    expect(store.getKey('terminal.paste', 'linux')).toBe('Ctrl+Shift+V')
  })

  it('leaves Linux pane actions unset', () => {
    expect(store.getKey('focusNextPane', 'linux')).toBe('')
    expect(store.getKey('closePane', 'linux')).toBe('')
    expect(store.getKey('focusNextPane', 'windows')).toBe('Leader+Alt+ArrowRight')
  })

  it('only registers the command palette on the web', () => {
    expect(store.isEnabledOn('commandPalette', 'web')).toBe(true)
    expect(store.isEnabledOn('toggleSidebar', 'web')).toBe(false)
    expect(store.isEnabledOn('toggleSidebar', 'desktop')).toBe(true)
  })

  it('keeps overrides per platform', () => {
    store.setKeybinding('toggleSidebar', 'Leader+Alt+B', 'macos')
    expect(store.getKey('toggleSidebar', 'macos')).toBe('Leader+Alt+B')
    expect(store.getKey('toggleSidebar', 'windows')).toBe('Leader+B')
  })

  it('supports unset and reset', () => {
    store.clearKeybinding('toggleSidebar', 'macos')
    expect(store.getKey('toggleSidebar', 'macos')).toBe('')
    expect(store.getKeybinding('toggleSidebar')?.isModified).toBe(true)

    store.resetKeybinding('toggleSidebar', 'macos')
    expect(store.getKey('toggleSidebar', 'macos')).toBe('Leader+B')
    expect(store.getKeybinding('toggleSidebar')?.isModified).toBe(false)
  })

  it('detects duplicates and reserved combinations', () => {
    expect(store.checkConflict('toggleSidebar', 'Leader+Shift+P')?.code).toBe('duplicate-in-scope')
    expect(store.checkConflict('toggleSidebar', 'Leader+W')?.code).toBe('system-reserved')
    expect(store.checkConflict('toggleSidebar', 'Leader+Alt+K')).toBeNull()
  })

  it('does not dispatch web-disabled actions', () => {
    const event = keyboardEvent('b', { code: 'KeyB', metaKey: true })
    expect(store.findMatchingAction(event, 'global', 'macos', 'web')).toBeNull()
    expect(store.findMatchingAction(event, 'global', 'macos', 'desktop')).toBe('toggleSidebar')

    const palette = keyboardEvent('p', { code: 'KeyP', metaKey: true, shiftKey: true })
    expect(store.findMatchingAction(palette, 'global', 'macos', 'web')).toBe('commandPalette')
  })

  it('matches terminal scope by platform', () => {
    const macCopy = keyboardEvent('c', { code: 'KeyC', metaKey: true })
    expect(store.findMatchingAction(macCopy, 'terminal', 'macos', 'desktop')).toBe('terminal.copySelection')

    const winCopy = keyboardEvent('c', { code: 'KeyC', ctrlKey: true, shiftKey: true })
    expect(store.findMatchingAction(winCopy, 'terminal', 'windows', 'desktop')).toBe('terminal.copySelection')
  })
})

describe('composable action matching', () => {
  let store: KeybindingStore

  beforeEach(() => {
    localStorage.clear()
    store = new KeybindingStore('macos')
  })

  it('accepts the platform leader and the legacy Ctrl+Enter alias for send', () => {
    const leaderEnter = keyboardEvent('Enter', { metaKey: true })
    const legacyEnter = keyboardEvent('Enter', { ctrlKey: true })

    expect(store.matchesAction('sendMessage', leaderEnter, 'macos')).toBe(true)
    expect(store.matchesAction('sendMessage', legacyEnter, 'macos')).toBe(true)
    expect(store.matchesAction('sendMessage', keyboardEvent('Enter'), 'macos')).toBe(false)
  })

  it('drops the alias once the user rebinds the action', () => {
    store.setKeybinding('sendMessage', 'Leader+Shift+Enter', 'macos')

    expect(store.matchesAction('sendMessage', keyboardEvent('Enter', { metaKey: true, shiftKey: true }), 'macos')).toBe(
      true,
    )
    expect(store.matchesAction('sendMessage', keyboardEvent('Enter', { ctrlKey: true }), 'macos')).toBe(false)
  })
})

describe('keybinding storage migration', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('migrates v1 overrides to every platform bucket and drops the v1 key', () => {
    localStorage.setItem('opencode-keybindings', JSON.stringify({ toggleSidebar: 'Alt+B' }))

    const store = new KeybindingStore('macos')
    expect(store.getKey('toggleSidebar', 'macos')).toBe('Alt+B')
    expect(store.getKey('toggleSidebar', 'windows')).toBe('Alt+B')
    expect(store.getKey('toggleSidebar', 'linux')).toBe('Alt+B')
    expect(localStorage.getItem('opencode-keybindings')).toBeNull()
    expect(localStorage.getItem('opencode-keybindings:v2')).toBeTruthy()
  })

  it('round-trips backups in v2 shape and still imports v1 shape', () => {
    keybindingStore.resetAll()
    keybindingStore.setKeybinding('toggleSidebar', 'Leader+Alt+B', 'macos')
    const backup = exportKeybindingBackup()

    keybindingStore.resetAll()
    importKeybindingBackup(backup)
    expect(keybindingStore.getKey('toggleSidebar', 'macos')).toBe('Leader+Alt+B')

    importKeybindingBackup({ customKeys: { toggleSidebar: 'Alt+B' } })
    expect(keybindingStore.getKey('toggleSidebar', 'windows')).toBe('Alt+B')
  })
})
