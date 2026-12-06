import { describe, expect, it } from 'vitest'
import { formatOffset, getTimeZoneOffsetMs, getWallClock, listTimeZones, wallClockToEpochMs } from './timezone'

const hours = (ms: number) => ms / 3_600_000

describe('getTimeZoneOffsetMs', () => {
  it('handles fixed offsets', () => {
    expect(hours(getTimeZoneOffsetMs(Date.UTC(2026, 0, 1), 'Asia/Shanghai'))).toBe(8)
    expect(hours(getTimeZoneOffsetMs(Date.UTC(2026, 0, 1), 'UTC'))).toBe(0)
  })

  it('handles sub-hour offsets', () => {
    // Chatham 是 +12:45（夏季 +13:45）
    expect(getTimeZoneOffsetMs(Date.UTC(2026, 5, 1), 'Pacific/Chatham')).toBe(12.75 * 3_600_000)
  })

  it('switches with daylight saving time', () => {
    const winter = getTimeZoneOffsetMs(Date.UTC(2026, 0, 15), 'America/New_York')
    const summer = getTimeZoneOffsetMs(Date.UTC(2026, 6, 15), 'America/New_York')
    expect(winter).toBe(-5 * 3_600_000)
    expect(summer).toBe(-4 * 3_600_000)
  })

  it('formats offsets as ±HH:MM', () => {
    expect(formatOffset(8 * 3_600_000)).toBe('+08:00')
    expect(formatOffset(-5 * 3_600_000)).toBe('-05:00')
    expect(formatOffset(5.5 * 3_600_000)).toBe('+05:30')
    expect(formatOffset(0)).toBe('+00:00')
  })
})

describe('getWallClock', () => {
  it('renders an instant in the requested zone', () => {
    const fields = getWallClock(Date.UTC(2026, 11, 5, 12, 34, 56, 789), 'Asia/Shanghai')
    expect(fields).toEqual({
      year: 2026,
      month: 12,
      day: 5,
      hour: 20,
      minute: 34,
      second: 56,
      millisecond: 789,
    })
  })
})

describe('wallClockToEpochMs', () => {
  const fields = (overrides: Partial<{ year: number; month: number; day: number; hour: number; minute: number }>) => ({
    year: 2026,
    month: 12,
    day: 5,
    hour: 20,
    minute: 34,
    second: 56,
    millisecond: 0,
    ...overrides,
  })

  it('round-trips a normal wall clock', () => {
    const result = wallClockToEpochMs(fields({}), 'Asia/Shanghai')
    expect(result.gap).toBe(false)
    expect(result.ambiguous).toBe(false)
    expect(new Date(result.epochMs).toISOString()).toBe('2026-12-05T12:34:56.000Z')
  })

  it('picks the earlier instant during a DST overlap and exposes the second', () => {
    // 2026-11-01 01:30 America/New_York 出现两次
    const result = wallClockToEpochMs(
      { year: 2026, month: 11, day: 1, hour: 1, minute: 30, second: 0, millisecond: 0 },
      'America/New_York',
    )
    expect(result.ambiguous).toBe(true)
    expect(result.gap).toBe(false)
    expect(new Date(result.epochMs).toISOString()).toBe('2026-11-01T05:30:00.000Z')
    expect(new Date(result.secondEpochMs!).toISOString()).toBe('2026-11-01T06:30:00.000Z')
  })

  it('shifts forward when the wall clock falls into a DST gap', () => {
    // 2026-03-08 02:30 America/New_York 不存在
    const result = wallClockToEpochMs(
      { year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0, millisecond: 0 },
      'America/New_York',
    )
    expect(result.gap).toBe(true)
    expect(new Date(result.epochMs).toISOString()).toBe('2026-03-08T07:30:00.000Z')
  })
})

describe('listTimeZones', () => {
  it('includes UTC and major zones without duplicates', () => {
    const zones = listTimeZones()
    expect(zones).toContain('UTC')
    expect(zones).toContain('Asia/Shanghai')
    expect(new Set(zones).size).toBe(zones.length)
  })
})
