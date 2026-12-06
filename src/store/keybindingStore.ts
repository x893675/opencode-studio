// ============================================
// Keybinding Store - 快捷键配置
//
// 设计要点（见 docs/plans/keybindings-platform-leader.md）：
//   1. 默认值用 Leader 表达：macOS = ⌘，Windows / Linux = Ctrl
//   2. 匹配以 KeyboardEvent.code 为准，修复 macOS 上 ⌥ 组合与 Shift+符号匹配不到
//   3. 按平台分桶存储自定义绑定，改 macOS 不影响 Windows
//   4. 支持「未设置」（空绑定）
//   5. Web 端只保留命令面板一个键，其余不注册
// ============================================

import { detectPlatform, detectRuntime, type Platform } from '../utils/platform'
import { KEY_ONLY_KEYS, KEY_TO_CODE, SYSTEM_RESERVED, TERMINAL_RESERVED } from '../constants/keybindings'

export type KeybindingAction =
  // General
  | 'openSettings'
  | 'openSettingsShortcuts'
  | 'openProject'
  | 'commandPalette'
  | 'toggleSidebar'
  | 'toggleRightPanel'
  | 'focusInput'
  | 'saveFile'
  | 'toggleTheme'
  // Session
  | 'newSession'
  | 'previousSession'
  | 'nextSession'
  | 'previousTab'
  | 'nextTab'
  | 'closeTab'
  | 'archiveSession'
  | 'focusSessionSearch'
  // Terminal
  | 'toggleTerminal'
  | 'newTerminal'
  | 'terminal.copySelection'
  | 'terminal.paste'
  // Model
  | 'selectModel'
  | 'toggleAgent'
  // Message
  | 'sendMessage'
  | 'cancelMessage'
  | 'copyLastResponse'
  // Permission
  | 'toggleFullAuto'
  // Pane
  | 'focusNextPane'
  | 'focusPrevPane'
  | 'splitRight'
  | 'splitDown'
  | 'closePane'
  | 'togglePaneFullscreen'

export type KeybindingCategory = 'general' | 'session' | 'terminal' | 'model' | 'message' | 'permission' | 'pane'

export type KeybindingScope = 'global' | 'terminal'

/** 打开这些浮层时仍然生效；未列出的动作不受浮层影响（与改造前行为一致） */
export type KeybindingBlockContext = 'dialog' | 'dropdown' | 'shellMode'

export interface KeybindingDefinition {
  action: KeybindingAction
  category: KeybindingCategory
  scope: KeybindingScope
  /** 平台无关写法；null 表示默认不绑定 */
  key: string | null
  /** 仅当默认值必须按平台不同时使用；null = 该平台不设默认 */
  platformKeys?: Partial<Record<Platform, string | null>>
  /** 输入框聚焦时是否仍生效（单键动作才需要） */
  allowInInput?: boolean
  /** 这些浮层打开时不生效 */
  blockedBy?: KeybindingBlockContext[]
  /** 额外的等价写法（用户没改绑时才生效），用于兼容历史默认键 */
  aliases?: string[]
  /** Web 端是否注册（默认 false：浏览器端只留命令面板） */
  webEnabled?: boolean
}

export interface KeybindingConfig {
  action: KeybindingAction
  label: string
  description: string
  /** 当前平台默认值（'' = 未设置） */
  defaultKey: string
  /** 当前生效值（'' = 未设置） */
  currentKey: string
  category: KeybindingCategory
  scope: KeybindingScope
  /** 是否被用户改过 */
  isModified: boolean
}

export interface ParsedKeybinding {
  key: string
  /** 物理键位（字母/数字/符号），匹配以它为准 */
  code?: string
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
  /** 原始写法是否是 Leader（录制/显示要保留） */
  leader: boolean
}

export interface KeybindingBackup {
  version?: number
  /** v2 形状：按平台分桶 */
  overrides?: PlatformOverridesMap
  /** v1 形状：单键，兼容旧备份 */
  customKeys?: Record<string, string>
}

export type PlatformOverridesMap = Partial<Record<KeybindingAction, Partial<Record<Platform, string | null>>>>

type Listener = () => void

const STORAGE_KEY_V1 = 'opencode-keybindings'
const STORAGE_KEY_V2 = 'opencode-keybindings:v2'
const STORAGE_KEY_CORRUPT = 'opencode-keybindings:v2:corrupt'

/**
 * 默认快捷键定义
 *
 * 读写一律走 Leader；只有终端复制/粘贴、Linux 窗格这类平台语义差异用 platformKeys。
 */
const KEYBINDING_DEFINITIONS: KeybindingDefinition[] = [
  // General
  { action: 'commandPalette', category: 'general', scope: 'global', key: 'Leader+Shift+P', webEnabled: true },
  { action: 'openSettings', category: 'general', scope: 'global', key: 'Leader+,' },
  { action: 'openSettingsShortcuts', category: 'general', scope: 'global', key: null },
  { action: 'openProject', category: 'general', scope: 'global', key: 'Leader+O' },
  { action: 'toggleSidebar', category: 'general', scope: 'global', key: 'Leader+B' },
  { action: 'toggleRightPanel', category: 'general', scope: 'global', key: 'Leader+Shift+B' },
  { action: 'focusInput', category: 'general', scope: 'global', key: 'Leader+L' },
  { action: 'saveFile', category: 'general', scope: 'global', key: 'Leader+S' },
  { action: 'toggleTheme', category: 'general', scope: 'global', key: null },

  // Session
  { action: 'newSession', category: 'session', scope: 'global', key: 'Leader+N' },
  { action: 'previousSession', category: 'session', scope: 'global', key: 'Leader+Alt+ArrowUp' },
  { action: 'nextSession', category: 'session', scope: 'global', key: 'Leader+Alt+ArrowDown' },
  { action: 'previousTab', category: 'session', scope: 'global', key: 'Leader+Shift+[' },
  { action: 'nextTab', category: 'session', scope: 'global', key: 'Leader+Shift+]' },
  { action: 'closeTab', category: 'session', scope: 'global', key: null },
  { action: 'archiveSession', category: 'session', scope: 'global', key: null },
  { action: 'focusSessionSearch', category: 'session', scope: 'global', key: null },

  // Terminal
  { action: 'toggleTerminal', category: 'terminal', scope: 'global', key: 'Leader+J' },
  { action: 'newTerminal', category: 'terminal', scope: 'global', key: 'Leader+Shift+J' },
  {
    action: 'terminal.copySelection',
    category: 'terminal',
    scope: 'terminal',
    key: 'Leader+C',
    platformKeys: { windows: 'Ctrl+Shift+C', linux: 'Ctrl+Shift+C', other: 'Ctrl+Shift+C' },
  },
  {
    action: 'terminal.paste',
    category: 'terminal',
    scope: 'terminal',
    key: 'Leader+V',
    platformKeys: { windows: 'Ctrl+Shift+V', linux: 'Ctrl+Shift+V', other: 'Ctrl+Shift+V' },
  },

  // Model
  { action: 'selectModel', category: 'model', scope: 'global', key: 'Leader+Shift+M' },
  { action: 'toggleAgent', category: 'model', scope: 'global', key: 'Leader+Shift+A' },

  // Message
  {
    action: 'sendMessage',
    category: 'message',
    scope: 'global',
    key: 'Leader+Enter',
    // 改造前是 Ctrl+Enter（三平台一致），保留成等价键避免老用户按不出来
    aliases: ['Ctrl+Enter'],
    allowInInput: true,
    blockedBy: ['dialog'],
  },
  {
    action: 'cancelMessage',
    category: 'message',
    scope: 'global',
    key: 'Escape',
    allowInInput: true,
    blockedBy: ['dialog', 'dropdown', 'shellMode'],
  },
  { action: 'copyLastResponse', category: 'message', scope: 'global', key: 'Leader+Shift+K' },

  // Permission
  { action: 'toggleFullAuto', category: 'permission', scope: 'global', key: 'Leader+Shift+Y' },

  // Pane（Linux 的 Ctrl+Alt+方向键被窗口管理器占用，默认留空）
  {
    action: 'focusNextPane',
    category: 'pane',
    scope: 'global',
    key: 'Leader+Alt+ArrowRight',
    platformKeys: { linux: null },
  },
  {
    action: 'focusPrevPane',
    category: 'pane',
    scope: 'global',
    key: 'Leader+Alt+ArrowLeft',
    platformKeys: { linux: null },
  },
  {
    action: 'splitRight',
    category: 'pane',
    scope: 'global',
    key: 'Leader+Alt+Shift+ArrowRight',
    platformKeys: { linux: null },
  },
  {
    action: 'splitDown',
    category: 'pane',
    scope: 'global',
    key: 'Leader+Alt+Shift+ArrowDown',
    platformKeys: { linux: null },
  },
  {
    action: 'closePane',
    category: 'pane',
    scope: 'global',
    key: 'Leader+Alt+W',
    platformKeys: { windows: 'Ctrl+Shift+W', linux: null, other: 'Ctrl+Shift+W' },
  },
  {
    action: 'togglePaneFullscreen',
    category: 'pane',
    scope: 'global',
    key: 'Leader+Alt+F',
    platformKeys: { windows: 'Ctrl+Shift+F', linux: null, other: 'Ctrl+Shift+F' },
  },
]

/** 默认英文标签：设置页会用 i18n 覆盖，这里保证 config.label 永远可读 */
const KEYBINDING_LABELS: Record<KeybindingAction, string> = {
  openSettings: 'Open Settings',
  openSettingsShortcuts: 'Open Shortcuts Settings',
  openProject: 'Open Project',
  commandPalette: 'Command Palette',
  toggleSidebar: 'Toggle Sidebar',
  toggleRightPanel: 'Toggle Right Panel',
  focusInput: 'Focus Input',
  saveFile: 'Save Current File',
  toggleTheme: 'Toggle Theme',
  newSession: 'New Session',
  previousSession: 'Previous Session',
  nextSession: 'Next Session',
  previousTab: 'Previous Tab',
  nextTab: 'Next Tab',
  closeTab: 'Close Current Tab',
  archiveSession: 'Archive Session',
  focusSessionSearch: 'Focus Session Search',
  toggleTerminal: 'Toggle Terminal',
  newTerminal: 'New Terminal',
  'terminal.copySelection': 'Copy Terminal Selection',
  'terminal.paste': 'Paste Into Terminal',
  selectModel: 'Select Model',
  toggleAgent: 'Toggle Agent',
  sendMessage: 'Send Message',
  cancelMessage: 'Cancel Message',
  copyLastResponse: 'Copy Response',
  toggleFullAuto: 'Act Without Asking',
  focusNextPane: 'Focus Next Pane',
  focusPrevPane: 'Focus Previous Pane',
  splitRight: 'Split Right',
  splitDown: 'Split Down',
  closePane: 'Close Pane',
  togglePaneFullscreen: 'Toggle Pane Fullscreen',
}

const DEFINITION_BY_ACTION = new Map<KeybindingAction, KeybindingDefinition>(
  KEYBINDING_DEFINITIONS.map(definition => [definition.action, definition]),
)

/** 主键别名 → 规范化 */
function normalizeKeyName(key: string): string {
  const keyLower = key.toLowerCase()

  const aliases: Record<string, string> = {
    esc: 'escape',
    return: 'enter',
    space: ' ',
    spacebar: ' ',
    up: 'arrowup',
    down: 'arrowdown',
    left: 'arrowleft',
    right: 'arrowright',
    del: 'delete',
    ins: 'insert',
    pgup: 'pageup',
    pgdn: 'pagedown',
    pgdown: 'pagedown',
    backquote: '`',
    backtick: '`',
    comma: ',',
    period: '.',
    dot: '.',
    slash: '/',
    backslash: '\\',
    minus: '-',
    dash: '-',
    equal: '=',
    equals: '=',
    plus: '+',
    semicolon: ';',
    quote: "'",
    singlequote: "'",
    doublequote: '"',
    bracketleft: '[',
    bracketright: ']',
    capslock: 'capslock',
  }

  return aliases[keyLower] || keyLower
}

/**
 * 解析快捷键字符串。
 * 支持 Leader / Mod / Primary / CmdOrCtrl（按平台展开成 meta / ctrl）。
 */
export function parseKeybinding(keyStr: string, platform: Platform = detectPlatform()): ParsedKeybinding {
  const parsed: ParsedKeybinding = { key: '', ctrl: false, alt: false, shift: false, meta: false, leader: false }
  if (!keyStr) return parsed

  const parts: string[] = []
  let remaining = keyStr
  const modifiers = [
    'ctrl',
    'control',
    'alt',
    'option',
    'shift',
    'meta',
    'cmd',
    'command',
    'win',
    'super',
    'leader',
    'mod',
    'primary',
    'cmdorctrl',
  ]

  while (remaining.includes('+')) {
    const plusIndex = remaining.indexOf('+')
    const part = remaining.substring(0, plusIndex)
    if (part.length > 0) {
      parts.push(part)
      remaining = remaining.substring(plusIndex + 1)
    } else {
      if (remaining.length === 1 || !modifiers.includes(remaining.substring(1).split('+')[0].toLowerCase())) {
        parts.push('+')
        remaining = remaining.substring(1)
        break
      }
      remaining = remaining.substring(1)
    }
  }
  if (remaining.length > 0) parts.push(remaining)

  for (const part of parts) {
    const lower = part.toLowerCase()
    if (lower === 'ctrl' || lower === 'control') parsed.ctrl = true
    else if (lower === 'alt' || lower === 'option') parsed.alt = true
    else if (lower === 'shift') parsed.shift = true
    else if (lower === 'meta' || lower === 'cmd' || lower === 'command' || lower === 'win' || lower === 'super')
      parsed.meta = true
    else if (lower === 'leader' || lower === 'mod' || lower === 'primary' || lower === 'cmdorctrl') parsed.leader = true
    else parsed.key = normalizeKeyName(part)
  }

  if (parsed.leader) {
    if (platform === 'macos') parsed.meta = true
    else parsed.ctrl = true
  }

  if (parsed.key && !KEY_ONLY_KEYS.has(parsed.key)) {
    parsed.code = KEY_TO_CODE[parsed.key]
  }

  return parsed
}

function keybindingToNormalizedString(parsed: ParsedKeybinding): string {
  const parts: string[] = []
  if (parsed.ctrl) parts.push('ctrl')
  if (parsed.alt) parts.push('alt')
  if (parsed.shift) parts.push('shift')
  if (parsed.meta) parts.push('meta')
  parts.push(parsed.key)
  return parts.join('+')
}

export function normalizeKeybindingString(keyStr: string, platform: Platform = detectPlatform()): string {
  if (!keyStr) return ''
  return keybindingToNormalizedString(parseKeybinding(keyStr, platform))
}

const MODIFIER_GLYPHS: Record<Platform, { ctrl: string; alt: string; shift: string; meta: string }> = {
  macos: { ctrl: '⌃', alt: '⌥', shift: '⇧', meta: '⌘' },
  windows: { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Win' },
  linux: { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Super' },
  other: { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Meta' },
}

const KEY_DISPLAY: Record<string, string> = {
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  backspace: '⌫',
  delete: 'Del',
  escape: 'Esc',
  enter: '↵',
  ' ': 'Space',
  tab: 'Tab',
  capslock: 'Caps',
  pageup: 'PGUP',
  pagedown: 'PGDN',
  home: 'Home',
  end: 'End',
  insert: 'Ins',
}

function displayKey(key: string): string {
  if (KEY_DISPLAY[key]) return KEY_DISPLAY[key]
  if (key.length === 1) return key.toUpperCase()
  if (/^f\d{1,2}$/.test(key)) return key.toUpperCase()
  return key
}

/** 平台化的显示文本，顺序沿用各系统习惯：⌃ ⌥ ⇧ ⌘ / Ctrl Alt Shift Win */
export function formatKeybinding(parsed: ParsedKeybinding, platform: Platform = detectPlatform()): string {
  if (!parsed.key) return ''
  const glyphs = MODIFIER_GLYPHS[platform]
  const parts: string[] = []
  if (parsed.ctrl) parts.push(glyphs.ctrl)
  if (parsed.alt) parts.push(glyphs.alt)
  if (parsed.shift) parts.push(glyphs.shift)
  if (parsed.meta) parts.push(glyphs.meta)
  parts.push(displayKey(parsed.key))
  return parts.join(' + ')
}

/** 存储用紧凑写法：Leader 归一化，其余显式保留 */
export function formatKeybindingCompact(parsed: ParsedKeybinding, platform: Platform = detectPlatform()): string {
  if (!parsed.key) return ''
  const parts: string[] = []
  const leaderModifier: 'meta' | 'ctrl' = platform === 'macos' ? 'meta' : 'ctrl'
  const leaderPressed = parsed.leader || (leaderModifier === 'meta' ? parsed.meta : parsed.ctrl)

  if (leaderPressed) parts.push('Leader')
  if (parsed.ctrl && !(leaderPressed && leaderModifier === 'ctrl')) parts.push('Ctrl')
  if (parsed.alt) parts.push('Alt')
  if (parsed.shift) parts.push('Shift')
  if (parsed.meta && !(leaderPressed && leaderModifier === 'meta')) parts.push('Meta')

  const key = parsed.key
  const keyStr =
    key === 'arrowup'
      ? 'ArrowUp'
      : key === 'arrowdown'
        ? 'ArrowDown'
        : key === 'arrowleft'
          ? 'ArrowLeft'
          : key === 'arrowright'
            ? 'ArrowRight'
            : key === 'backspace'
              ? 'Backspace'
              : key === 'escape'
                ? 'Escape'
                : key === 'enter'
                  ? 'Enter'
                  : key === ' '
                    ? 'Space'
                    : key === 'delete'
                      ? 'Delete'
                      : key === 'tab'
                        ? 'Tab'
                        : key === 'pageup'
                          ? 'PageUp'
                          : key === 'pagedown'
                            ? 'PageDown'
                            : key.length === 1
                              ? key.toUpperCase()
                              : /^f\d{1,2}$/.test(key)
                                ? key.toUpperCase()
                                : key
  parts.push(keyStr)
  return parts.join('+')
}

/** 把 KeyboardEvent 录成可存储的写法（按平台把 Leader 归一化） */
export function keyEventToString(e: KeyboardEvent, platform: Platform = detectPlatform()): string {
  const key = normalizeKeyName(e.key)
  const parsed: ParsedKeybinding = {
    key,
    ctrl: e.ctrlKey,
    alt: e.altKey,
    shift: e.shiftKey,
    meta: e.metaKey,
    leader: false,
  }
  if (parsed.key && !KEY_ONLY_KEYS.has(parsed.key)) parsed.code = KEY_TO_CODE[parsed.key]
  return formatKeybindingCompact(parsed, platform)
}

/** 修饰键是否完全一致 */
function modifiersMatch(e: KeyboardEvent, parsed: ParsedKeybinding): boolean {
  return (
    e.ctrlKey === parsed.ctrl && e.altKey === parsed.alt && e.shiftKey === parsed.shift && e.metaKey === parsed.meta
  )
}

export function matchesParsedKeybinding(e: KeyboardEvent, parsed: ParsedKeybinding): boolean {
  if (!parsed.key) return false
  if (!modifiersMatch(e, parsed)) return false

  const eventKey = normalizeKeyName(e.key)
  if (eventKey === parsed.key) return true

  // 字母/数字/符号以物理键位为准：macOS 的 ⌥ 会合成为字符、Shift+[ 会变成 {
  if (parsed.code && e.code) return e.code === parsed.code
  return false
}

export function matchesKeybinding(e: KeyboardEvent, keyStr: string, platform: Platform = detectPlatform()): boolean {
  return matchesParsedKeybinding(e, parseKeybinding(keyStr, platform))
}

export function keybindingsEqual(a: string, b: string, platform: Platform = detectPlatform()): boolean {
  return normalizeKeybindingString(a, platform) === normalizeKeybindingString(b, platform)
}

export type KeybindingConflictCode =
  'duplicate-in-scope' | 'duplicate-cross-scope' | 'system-reserved' | 'wm-reserved' | 'terminal-reserved' | 'empty'

export interface KeybindingConflict {
  level: 'error' | 'warn'
  code: KeybindingConflictCode
  otherAction?: KeybindingAction
}

interface DispatchEntry {
  action: KeybindingAction
  parsed: ParsedKeybinding
}

export class KeybindingStore {
  private overrides: PlatformOverridesMap = {}
  private listeners: Set<Listener> = new Set()
  private _snapshot: KeybindingConfig[] = []
  private _version = 0
  private dispatchCache = new Map<Platform, { version: number; entries: DispatchEntry[] }>()

  private platform: Platform

  constructor(platform: Platform = detectPlatform()) {
    this.platform = platform
    this.loadFromStorage()
    this.updateSnapshot()
  }

  // ============================================
  // Storage
  // ============================================

  private loadFromStorage(): void {
    this.overrides = {}
    try {
      const rawV2 = localStorage.getItem(STORAGE_KEY_V2)
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as { version?: number; overrides?: PlatformOverridesMap }
        if (parsed && typeof parsed === 'object' && parsed.overrides && typeof parsed.overrides === 'object') {
          this.overrides = parsed.overrides
          return
        }
        localStorage.setItem(STORAGE_KEY_CORRUPT, rawV2)
      }

      // v1 迁移：旧的平铺 { action: key } 全部是用户改过的，写到所有平台桶。
      const rawV1 = localStorage.getItem(STORAGE_KEY_V1)
      if (!rawV1) return
      const customKeys = JSON.parse(rawV1) as Record<string, unknown>
      if (!customKeys || typeof customKeys !== 'object') return

      const next: PlatformOverridesMap = {}
      for (const definition of KEYBINDING_DEFINITIONS) {
        const value = customKeys[definition.action]
        if (typeof value !== 'string' || !value.trim()) continue
        next[definition.action] = { macos: value, windows: value, linux: value, other: value }
      }
      this.overrides = next

      // 先写 v2、读回校验，再删 v1：写失败时旧配置仍在
      if (this.persist()) {
        localStorage.removeItem(STORAGE_KEY_V1)
      }
    } catch {
      // ignore：存储不可用时按默认值运行
    }
  }

  private persist(): boolean {
    try {
      localStorage.setItem(STORAGE_KEY_V2, JSON.stringify({ version: 2, overrides: this.overrides }))
      return localStorage.getItem(STORAGE_KEY_V2) !== null
    } catch {
      return false
    }
  }

  private save(): void {
    if (!this.persist()) return
    this._version += 1
    this.dispatchCache.clear()
  }

  // ============================================
  // Subscription
  // ============================================

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notify(): void {
    this.updateSnapshot()
    this.listeners.forEach(listener => listener())
  }

  private updateSnapshot(): void {
    const previous = this._snapshot
    this._snapshot = KEYBINDING_DEFINITIONS.map(definition => {
      const currentKey = this.currentKey(definition.action, this.platform)
      const defaultKey = this.defaultKey(definition.action, this.platform)
      const old = previous.find(item => item.action === definition.action)
      return {
        action: definition.action,
        label: KEYBINDING_LABELS[definition.action],
        description: old?.description ?? definition.action,
        defaultKey,
        currentKey,
        category: definition.category,
        scope: definition.scope,
        isModified: this.isModified(definition.action, this.platform),
      }
    })
  }

  // ============================================
  // Resolution
  // ============================================

  getPlatform(): Platform {
    return this.platform
  }

  getDefinition(action: KeybindingAction): KeybindingDefinition | undefined {
    return DEFINITION_BY_ACTION.get(action)
  }

  isEnabledOn(action: KeybindingAction, runtime: 'desktop' | 'web' = detectRuntime()): boolean {
    const definition = DEFINITION_BY_ACTION.get(action)
    if (!definition) return false
    if (runtime === 'desktop') return true
    return definition.webEnabled === true
  }

  defaultKey(action: KeybindingAction, platform: Platform = this.platform): string {
    const definition = DEFINITION_BY_ACTION.get(action)
    if (!definition) return ''
    if (definition.platformKeys && platform in definition.platformKeys) {
      return definition.platformKeys[platform] ?? ''
    }
    return definition.key ?? ''
  }

  isModified(action: KeybindingAction, platform: Platform = this.platform): boolean {
    const bucket = this.overrides[action]
    return Boolean(bucket && platform in bucket)
  }

  currentKey(action: KeybindingAction, platform: Platform = this.platform): string {
    const bucket = this.overrides[action]
    if (bucket && platform in bucket) {
      return bucket[platform] ?? ''
    }
    return this.defaultKey(action, platform)
  }

  // ============================================
  // Getters
  // ============================================

  getAll(): KeybindingConfig[] {
    return this._snapshot
  }

  getByCategory(category: KeybindingCategory): KeybindingConfig[] {
    return this._snapshot.filter(item => item.category === category)
  }

  getKeybinding(action: KeybindingAction): KeybindingConfig | undefined {
    return this._snapshot.find(item => item.action === action)
  }

  getKey(action: KeybindingAction, platform: Platform = this.platform): string {
    return this.currentKey(action, platform)
  }

  isKeyUsed(
    keyStr: string,
    excludeAction?: KeybindingAction,
    scope?: KeybindingScope,
    platform: Platform = this.platform,
  ): boolean {
    const normalized = normalizeKeybindingString(keyStr, platform)
    if (!normalized) return false
    return KEYBINDING_DEFINITIONS.some(definition => {
      if (definition.action === excludeAction) return false
      if (scope !== undefined && definition.scope !== scope) return false
      const key = this.currentKey(definition.action, platform)
      return normalizeKeybindingString(key, platform) === normalized
    })
  }

  findActionByKey(
    keyStr: string,
    scope?: KeybindingScope,
    platform: Platform = this.platform,
  ): KeybindingAction | null {
    const normalized = normalizeKeybindingString(keyStr, platform)
    if (!normalized) return null
    const definition = KEYBINDING_DEFINITIONS.find(item => {
      if (scope !== undefined && item.scope !== scope) return false
      return normalizeKeybindingString(this.currentKey(item.action, platform), platform) === normalized
    })
    return definition?.action ?? null
  }

  /**
   * 某个动作是否由这个事件触发（含历史别名）。
   * 组件内自行消费的快捷键（发送消息、保存）走这里，避免在调用点重复拼匹配逻辑。
   */
  matchesAction(action: KeybindingAction, event: KeyboardEvent, platform: Platform = this.platform): boolean {
    const key = this.currentKey(action, platform)
    if (key && matchesKeybinding(event, key, platform)) return true
    // 用户显式改绑后不再回退到别名，避免「改完还生效」的困惑
    if (this.isModified(action, platform)) return false
    const aliases = DEFINITION_BY_ACTION.get(action)?.aliases ?? []
    return aliases.some(alias => matchesKeybinding(event, alias, platform))
  }

  findMatchingAction(
    event: KeyboardEvent,
    scope: KeybindingScope,
    platform: Platform = this.platform,
    runtime: 'desktop' | 'web' = detectRuntime(),
  ): KeybindingAction | null {
    for (const entry of this.getDispatchEntries(scope, platform)) {
      if (!this.isEnabledOn(entry.action, runtime)) continue
      if (matchesParsedKeybinding(event, entry.parsed)) return entry.action
    }
    return null
  }

  private getDispatchEntries(scope: KeybindingScope, platform: Platform): DispatchEntry[] {
    const cached = this.dispatchCache.get(platform)
    if (cached && cached.version === this._version) {
      return cached.entries.filter(entry => DEFINITION_BY_ACTION.get(entry.action)?.scope === scope)
    }

    const entries: DispatchEntry[] = []
    for (const definition of KEYBINDING_DEFINITIONS) {
      const key = this.currentKey(definition.action, platform)
      if (!key) continue
      entries.push({ action: definition.action, parsed: parseKeybinding(key, platform) })
    }
    this.dispatchCache.set(platform, { version: this._version, entries })
    return entries.filter(entry => DEFINITION_BY_ACTION.get(entry.action)?.scope === scope)
  }

  /** 派发用：返回当前平台、当前 scope 的全部有效绑定（缓存，keydown 不再解析） */
  getGlobalEntries(platform: Platform = this.platform): DispatchEntry[] {
    return this.getDispatchEntries('global', platform)
  }

  // ============================================
  // Conflict detection
  // ============================================

  checkConflict(
    action: KeybindingAction,
    keyStr: string,
    platform: Platform = this.platform,
  ): KeybindingConflict | null {
    if (!keyStr.trim()) return null
    const definition = DEFINITION_BY_ACTION.get(action)
    if (!definition) return null
    const normalized = normalizeKeybindingString(keyStr, platform)
    if (!normalized) return null

    for (const other of KEYBINDING_DEFINITIONS) {
      if (other.action === action) continue
      const key = this.currentKey(other.action, platform)
      if (!key) continue
      if (normalizeKeybindingString(key, platform) !== normalized) continue
      return {
        level: 'error',
        code: other.scope === definition.scope ? 'duplicate-in-scope' : 'duplicate-cross-scope',
        otherAction: other.action,
      }
    }

    if (SYSTEM_RESERVED[platform].includes(normalized)) {
      return { level: 'error', code: platform === 'linux' ? 'wm-reserved' : 'system-reserved' }
    }
    if (definition.scope === 'terminal' && TERMINAL_RESERVED.includes(normalized)) {
      return { level: 'warn', code: 'terminal-reserved' }
    }
    return null
  }

  // ============================================
  // Mutations
  // ============================================

  setKeybinding(action: KeybindingAction, newKey: string, platform: Platform = this.platform): boolean {
    if (!DEFINITION_BY_ACTION.has(action)) return false
    const trimmed = newKey.trim()
    const bucket = { ...(this.overrides[action] ?? {}) }
    bucket[platform] = trimmed ? trimmed : null
    this.overrides = { ...this.overrides, [action]: bucket }
    this.save()
    this.notify()
    return true
  }

  /** 清空某个动作在当前平台的绑定（显示为「未设置」） */
  clearKeybinding(action: KeybindingAction, platform: Platform = this.platform): boolean {
    if (!DEFINITION_BY_ACTION.has(action)) return false
    const bucket = { ...(this.overrides[action] ?? {}) }
    bucket[platform] = null
    this.overrides = { ...this.overrides, [action]: bucket }
    this.save()
    this.notify()
    return true
  }

  /** 恢复某个动作在当前平台的默认值 */
  resetKeybinding(action: KeybindingAction, platform: Platform = this.platform): boolean {
    if (!DEFINITION_BY_ACTION.has(action)) return false
    const bucket = { ...(this.overrides[action] ?? {}) }
    delete bucket[platform]
    const next = { ...this.overrides }
    if (Object.keys(bucket).length === 0) delete next[action]
    else next[action] = bucket
    this.overrides = next
    this.save()
    this.notify()
    return true
  }

  resetAll(): void {
    this.overrides = {}
    this.save()
    this.notify()
  }

  /** 备份导出用：当前全部平台覆盖（深拷贝） */
  getOverridesSnapshot(): PlatformOverridesMap {
    return JSON.parse(JSON.stringify(this.overrides)) as PlatformOverridesMap
  }
}

export const keybindingStore = new KeybindingStore()

/** 稳定引用的订阅函数（useSyncExternalStore 的 subscribe 每次渲染换新会反复重绑） */
export const subscribeKeybindingStore = (listener: () => void): (() => void) => keybindingStore.subscribe(listener)

export function exportKeybindingBackup(): KeybindingBackup {
  return { version: 2, overrides: keybindingStore.getOverridesSnapshot() }
}

export function importKeybindingBackup(raw: unknown): void {
  const parsed = raw && typeof raw === 'object' ? (raw as KeybindingBackup) : undefined

  // v2：按平台分桶
  if (parsed?.overrides && typeof parsed.overrides === 'object') {
    keybindingStore.resetAll()
    for (const [action, bucket] of Object.entries(parsed.overrides)) {
      if (!bucket || typeof bucket !== 'object') continue
      for (const [platform, value] of Object.entries(bucket as Record<string, unknown>)) {
        if (value !== null && typeof value !== 'string') continue
        keybindingStore.setKeybinding(
          action as KeybindingAction,
          typeof value === 'string' ? value : '',
          platform as Platform,
        )
      }
    }
    return
  }

  // v1：单键，落到所有平台
  const customKeys = parsed?.customKeys && typeof parsed.customKeys === 'object' ? parsed.customKeys : {}
  keybindingStore.resetAll()
  for (const definition of KEYBINDING_DEFINITIONS) {
    const value = (customKeys as Record<string, unknown>)[definition.action]
    if (typeof value !== 'string' || !value.trim()) continue
    for (const platform of ['macos', 'windows', 'linux', 'other'] as Platform[]) {
      keybindingStore.setKeybinding(definition.action, value, platform)
    }
  }
}

/** 测试/文档生成用：拿到定义表 */
export function getKeybindingDefinitions(): KeybindingDefinition[] {
  return KEYBINDING_DEFINITIONS
}
