// ============================================
// 平台与运行时探测
//
// Platform 决定主修饰键（Leader）：macOS = ⌘，Windows / Linux = Ctrl。
// Runtime 决定是否注册应用级快捷键：浏览器里不注册（会与浏览器冲突），
// 桌面端（Tauri）正常注册。
// ============================================

import { getDesktopPlatform, isTauri } from './tauri'

export type Platform = 'macos' | 'windows' | 'linux' | 'other'
export type Runtime = 'desktop' | 'web'

let cachedPlatform: Platform | null = null
let cachedRuntime: Runtime | null = null

export function detectRuntime(): Runtime {
  if (!cachedRuntime) {
    cachedRuntime = isTauri() ? 'desktop' : 'web'
  }
  return cachedRuntime
}

export function detectPlatform(): Platform {
  if (!cachedPlatform) {
    cachedPlatform = computePlatform()
  }
  return cachedPlatform
}

function computePlatform(): Platform {
  if (typeof navigator === 'undefined') return 'other'

  // 移动端（含 iPadOS 伪装桌面 UA）统一走 other：Leader 退化为 Ctrl，不猜 ⌘
  const ua = navigator.userAgent ?? ''
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return 'other'

  if (isTauri()) {
    const desktop = getDesktopPlatform()
    if (desktop !== 'other') return desktop
  }

  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
  const platformHint = (uaData?.platform || navigator.platform || '').toLowerCase()
  const haystack = `${platformHint} ${ua}`.toLowerCase()

  if (platformHint.includes('mac') || haystack.includes('mac os x') || haystack.includes('macintosh')) return 'macos'
  if (platformHint.includes('win') || haystack.includes('windows')) return 'windows'
  if (platformHint.includes('linux') || platformHint.includes('x11') || haystack.includes('linux')) return 'linux'
  return 'other'
}

/** macOS 语义（⌘ / ⌥ / ⇧ 符号、⌘C 复制等）只对真正的 macOS 生效 */
export function isMacLike(): boolean {
  return detectPlatform() === 'macos'
}

export function leaderModifier(): 'meta' | 'ctrl' {
  return detectPlatform() === 'macos' ? 'meta' : 'ctrl'
}

export function leaderLabel(): '⌘' | 'Ctrl' {
  return detectPlatform() === 'macos' ? '⌘' : 'Ctrl'
}

/** 仅测试用：清掉模块级缓存，便于在同一进程里切平台 */
export function __resetPlatformCacheForTests(): void {
  cachedPlatform = null
  cachedRuntime = null
}
