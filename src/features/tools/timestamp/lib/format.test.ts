import { describe, expect, it } from 'vitest'
import { parseTimestamp } from './parse'
import { buildTimestampOutputs, dayOfYear, formatIsoUtc, formatRfc2822, formatRfc3339, isoWeek } from './format'
import { getWallClock } from './timezone'

const tz = 'Asia/Shanghai'
const instant = parseTimestamp('2026-12-05T20:34:56.789+08:00', { timeZone: tz })

describe('formatters', () => {
  it('formats ISO 8601 in UTC', () => {
    expect(formatIsoUtc(instant.epochMs)).toBe('2026-12-05T12:34:56.789Z')
  })

  it('formats RFC 3339 with the target offset', () => {
    const fields = getWallClock(instant.epochMs, tz)
    expect(formatRfc3339(instant.epochMs, fields, tz)).toBe('2026-12-05T20:34:56.789+08:00')
  })

  it('formats RFC 2822 with English abbreviations', () => {
    const fields = getWallClock(instant.epochMs, tz)
    expect(formatRfc2822(fields, 8 * 3_600_000)).toBe('Sat, 05 Dec 2026 20:34:56 +0800')
  })

  it('computes day of year and ISO week', () => {
    const fields = getWallClock(instant.epochMs, tz)
    expect(dayOfYear(fields)).toBe(339)
    expect(isoWeek(fields)).toEqual({ year: 2026, week: 49 })
  })

  it('assigns the ISO week of the year that owns the Thursday', () => {
    // 2026-12-31 是周四，2027-01-01 属于 2026 年第 53 周
    const edge = getWallClock(Date.UTC(2026, 11, 31, 12), tz)
    expect(isoWeek(edge)).toEqual({ year: 2026, week: 53 })
    const next = getWallClock(Date.UTC(2027, 0, 1, 12), tz)
    expect(isoWeek(next)).toEqual({ year: 2026, week: 53 })
  })
})

describe('buildTimestampOutputs', () => {
  const rows = buildTimestampOutputs(instant, tz, { now: instant.epochMs + 3 * 86_400_000, locale: 'en' })
  const value = (id: string) => rows.find(row => row.id === id)?.value

  it('lists every documented row in a stable order', () => {
    expect(rows.map(row => row.id)).toEqual([
      'unixSeconds',
      'unixMillis',
      'unixMicros',
      'unixNanos',
      'isoUtc',
      'rfc3339',
      'rfc2822',
      'httpDate',
      'local',
      'targetZone',
      'dateOnly',
      'timeOnly',
      'calendar',
      'relative',
    ])
  })

  it('converts the instant to every epoch unit', () => {
    expect(value('unixSeconds')).toBe('1796474096')
    expect(value('unixMillis')).toBe('1796474096789')
    expect(value('unixMicros')).toBe('1796474096789000')
    expect(value('unixNanos')).toBe('1796474096789000000')
  })

  it('keeps microseconds/nanoseconds exact when the input is finer', () => {
    const fine = parseTimestamp('1796474096789012345', { timeZone: tz })
    const fineRows = buildTimestampOutputs(fine, tz, { now: fine.epochMs, locale: 'en' })
    const get = (id: string) => fineRows.find(row => row.id === id)?.value
    expect(get('unixNanos')).toBe('1796474096789012345')
    expect(get('unixMicros')).toBe('1796474096789012')
    expect(get('unixMillis')).toBe('1796474096789')
  })

  it('floors negative epochs for Unix seconds', () => {
    const negative = parseTimestamp('-1500', { timeZone: tz, unit: 'ms' })
    const negativeRows = buildTimestampOutputs(negative, tz, { now: 0, locale: 'en' })
    expect(negativeRows.find(row => row.id === 'unixSeconds')?.value).toBe('-2')
    expect(negativeRows.find(row => row.id === 'unixMillis')?.value).toBe('-1500')
  })

  it('renders target-zone and UTC representations', () => {
    expect(value('isoUtc')).toBe('2026-12-05T12:34:56.789Z')
    expect(value('rfc3339')).toBe('2026-12-05T20:34:56.789+08:00')
    expect(value('rfc2822')).toBe('Sat, 05 Dec 2026 20:34:56 +0800')
    expect(value('httpDate')).toBe('Sat, 05 Dec 2026 12:34:56 GMT')
    expect(value('targetZone')).toBe('2026-12-05 20:34:56.789 +08:00')
    expect(value('dateOnly')).toBe('2026-12-05')
    expect(value('timeOnly')).toBe('20:34:56.789')
  })

  it('describes the weekday, day of year and ISO week', () => {
    expect(value('calendar')).toBe('Sat · D339 · W49/2026')
  })

  it('formats relative time against the provided now', () => {
    expect(value('relative')).toBe('3 days ago')
  })
})
