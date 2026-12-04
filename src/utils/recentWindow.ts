// ============================================
// recentWindow — 侧栏默认展示的时间窗口
//
// 侧栏一次把全量项目和全量会话铺开会直接失去焦点：项目多、会话多，
// 真正在动的几个反而被埋掉。默认只显示窗口内的条目，更早的折叠在
// 「加载更早的…」后面，按需展开。
//
// 窗口取「最近 7 天」而不是自然周：周一早上自然周只剩当天，列表会突然
// 塌成一条；滚动窗口的行为更稳定，也与「全部会话」里既有的本周分组一致
//（`allSessionBucket` 用的是同一个常量，所以分组边界和折叠边界永远对齐）。
// ============================================

const DAY_MS = 24 * 60 * 60 * 1000

export const RECENT_WINDOW_DAYS = 7
export const RECENT_WINDOW_MS = RECENT_WINDOW_DAYS * DAY_MS

/** 窗口下界（含） */
export function recentCutoff(now: number = Date.now()): number {
  return now - RECENT_WINDOW_MS
}

/**
 * 时间戳是否落在窗口内。
 *
 * 缺失时间戳（0/undefined）一律算「更早」：空项目、临时目录的
 * `time.active` 可能没有值，不应该因此被当成刚刚活跃。
 */
export function isWithinRecentWindow(timestamp: number | undefined, now: number = Date.now()): boolean {
  if (!timestamp) return false
  return timestamp >= recentCutoff(now)
}
