import { describe, expect, it } from 'vitest'
import { RECENT_WINDOW_MS, isWithinRecentWindow, recentCutoff } from './recentWindow'

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0)

describe('recentWindow', () => {
  it('窗口是 7 天', () => {
    expect(RECENT_WINDOW_MS).toBe(7 * 24 * 60 * 60 * 1000)
    expect(recentCutoff(NOW)).toBe(NOW - RECENT_WINDOW_MS)
  })

  it('窗口内（含边界）算最近', () => {
    expect(isWithinRecentWindow(NOW, NOW)).toBe(true)
    expect(isWithinRecentWindow(NOW - 1, NOW)).toBe(true)
    expect(isWithinRecentWindow(recentCutoff(NOW), NOW)).toBe(true)
  })

  it('早于窗口 1ms 就不算', () => {
    expect(isWithinRecentWindow(recentCutoff(NOW) - 1, NOW)).toBe(false)
  })

  it('缺少时间戳（0）不算，避免空项目被当成刚刚活跃', () => {
    expect(isWithinRecentWindow(0, NOW)).toBe(false)
    // 关键：now 很小时 0 也落在窗口内，必须靠显式判断挡住
    expect(isWithinRecentWindow(0, 1_000)).toBe(false)
  })
})
