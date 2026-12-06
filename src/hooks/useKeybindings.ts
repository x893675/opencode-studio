// ============================================
// useKeybindings - 快捷键系统 React Hook
// ============================================

import { useEffect, useCallback, useSyncExternalStore } from 'react'
import {
  keybindingStore,
  subscribeKeybindingStore,
  matchesParsedKeybinding,
  type KeybindingAction,
  type KeybindingConfig,
  type KeybindingConflict,
  type KeybindingScope,
} from '../store/keybindingStore'

/**
 * 快捷键动作处理器
 */
export type KeybindingHandlers = Partial<Record<KeybindingAction, () => void>>

/**
 * 订阅快捷键配置的 Hook
 */
export function useKeybindingStore() {
  const keybindings = useSyncExternalStore(
    subscribeKeybindingStore,
    () => keybindingStore.getAll(),
    () => keybindingStore.getAll(),
  )

  const setKeybinding = useCallback((action: KeybindingAction, newKey: string) => {
    return keybindingStore.setKeybinding(action, newKey)
  }, [])

  const clearKeybinding = useCallback((action: KeybindingAction) => {
    return keybindingStore.clearKeybinding(action)
  }, [])

  const resetKeybinding = useCallback((action: KeybindingAction) => {
    return keybindingStore.resetKeybinding(action)
  }, [])

  const resetAll = useCallback(() => {
    keybindingStore.resetAll()
  }, [])

  const getKey = useCallback((action: KeybindingAction) => {
    return keybindingStore.getKey(action)
  }, [])

  const isKeyUsed = useCallback((keyStr: string, excludeAction?: KeybindingAction, scope?: KeybindingScope) => {
    return keybindingStore.isKeyUsed(keyStr, excludeAction, scope)
  }, [])

  const checkConflict = useCallback((action: KeybindingAction, keyStr: string): KeybindingConflict | null => {
    return keybindingStore.checkConflict(action, keyStr)
  }, [])

  const getByCategory = useCallback((category: KeybindingConfig['category']) => {
    return keybindingStore.getByCategory(category)
  }, [])

  return {
    keybindings,
    setKeybinding,
    clearKeybinding,
    resetKeybinding,
    resetAll,
    getKey,
    isKeyUsed,
    checkConflict,
    getByCategory,
  }
}

export interface OpenLayerContext {
  dialog: boolean
  dropdown: boolean
  shellMode: boolean
}

function readOpenLayers(target: HTMLElement | null): OpenLayerContext {
  return {
    dialog: document.querySelector('[role="dialog"]') !== null || document.querySelector('[data-modal]') !== null,
    dropdown: document.querySelector('[data-dropdown-open]') !== null,
    // shell mode 的输入框自己处理 Escape（退出 shell mode）
    shellMode: target?.closest('[data-shell-mode]') != null,
  }
}

/**
 * 全局快捷键监听 Hook
 *
 * 派发顺序：Web 端启用规则 → 空绑定跳过 → 修饰键精确匹配（e.code 优先）
 *   → 浮层屏蔽（blockedBy）→ 输入框规则（allowInInput）→ 执行
 *
 * @param handlers - 快捷键动作处理器映射
 * @param enabled - 是否启用监听 (默认 true)
 */
export function useGlobalKeybindings(handlers: KeybindingHandlers, enabled = true) {
  useEffect(() => {
    if (!enabled) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      // 输入法组合中：任何全局键都不该抢
      if (e.isComposing || e.keyCode === 229) return
      // AltGr 在德语/波兰语等布局里是 Ctrl+Alt，会产出字符
      if (typeof e.getModifierState === 'function' && e.getModifierState('AltGraph')) return

      const target = e.target as HTMLElement | null
      const isInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable === true
      const inXterm = target?.closest('.xterm') != null
      const hasModifier = e.altKey || e.ctrlKey || e.metaKey

      // 终端里只放行带修饰键的全局动作（⌘J / ⌘, 之类），单键（Esc 等）留给 shell / vim
      if (inXterm && !hasModifier) return

      const layers = readOpenLayers(target)

      for (const entry of keybindingStore.getGlobalEntries()) {
        if (!keybindingStore.isEnabledOn(entry.action)) continue
        if (!matchesParsedKeybinding(e, entry.parsed)) continue

        const definition = keybindingStore.getDefinition(entry.action)
        if (!definition) continue

        if (definition.blockedBy?.some(context => layers[context])) continue
        if (isInput && !definition.allowInInput && !hasModifier) continue

        const handler = handlers[entry.action]
        if (!handler) continue

        e.preventDefault()
        e.stopPropagation()
        handler()
        return
      }
    }

    // 使用 capture 阶段以便在其他处理器之前捕获
    document.addEventListener('keydown', handleKeyDown, { capture: true })

    return () => {
      document.removeEventListener('keydown', handleKeyDown, { capture: true })
    }
  }, [handlers, enabled])
}

/**
 * 获取快捷键显示文本的 Hook
 */
export function useKeybindingLabel(action: KeybindingAction): string {
  const { keybindings } = useKeybindingStore()
  const kb = keybindings.find(k => k.action === action)
  return kb?.currentKey ?? ''
}
