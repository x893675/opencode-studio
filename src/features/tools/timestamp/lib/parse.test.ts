import { describe, expect, it } from 'vitest'
import { detectEpochUnit, parseTimestamp, TimestampError } from './parse'
import { getWallClock } from './timezone'

const tz = 'Asia/Shanghai'

function failure(input: string, options: Parameters<typeof parseTimestamp>[1] = { timeZone: tz }): TimestampError {
  try {
    parseTimestamp(input, options)
  } catch (error) {
    expect(error).toBeInstanceOf(TimestampError)
    return error as TimestampError
  }
  throw new Error(`expected ${input} to fail`)
}

describe('detectEpochUnit', () => {
  it('maps digit counts to units', () => {
    expect(detectEpochUnit('1796476496')).toBe('s')
    expect(detectEpochUnit('1796476496000')).toBe('ms')
    expect(detectEpochUnit('1796476496000000')).toBe('us')
    expect(detectEpochUnit('1796476496000000000')).toBe('ns')
    expect(detectEpochUnit('-1796476496')).toBe('s')
  })
})

describe('epoch input', () => {
  it('parses seconds, milliseconds, microseconds and nanoseconds exactly', () => {
    const seconds = parseTimestamp('1796476496', { timeZone: tz })
    expect(seconds.kind).toBe('epoch')
    expect(seconds.unit).toBe('s')
    expect(seconds.epochMs).toBe(1_796_476_496_000)
    expect(seconds.epochNs).toBe(1_796_476_496_000_000_000n)

    expect(parseTimestamp('1796476496123', { timeZone: tz }).epochMs).toBe(1_796_476_496_123)
    expect(parseTimestamp('1796476496123456', { timeZone: tz }).epochMs).toBe(1_796_476_496_123)
    expect(parseTimestamp('1796476496123456789', { timeZone: tz }).epochMs).toBe(1_796_476_496_123)
  })

  it('marks micro/nanosecond input as truncated for date rendering', () => {
    expect(parseTimestamp('1796476496000000', { timeZone: tz }).truncated).toBe(true)
    expect(parseTimestamp('1796476496000000000', { timeZone: tz }).truncated).toBe(true)
    expect(parseTimestamp('1796476496', { timeZone: tz }).truncated).toBe(false)
  })

  it('honours an explicit unit override', () => {
    const parsed = parseTimestamp('1796476496', { timeZone: tz, unit: 'ms' })
    expect(parsed.unit).toBe('ms')
    expect(parsed.epochMs).toBe(1_796_476_496)
  })

  it('parses negative epochs with floor semantics', () => {
    const parsed = parseTimestamp('-1500', { timeZone: tz, unit: 'ms' })
    expect(parsed.epochMs).toBe(-1500)
    expect(parsed.epochNs).toBe(-1_500_000_000n)
  })

  it('parses fractional seconds', () => {
    const parsed = parseTimestamp('1796476496.789', { timeZone: tz })
    expect(parsed.epochNs).toBe(1_796_476_496_789_000_000n)
    expect(parsed.epochMs).toBe(1_796_476_496_789)
  })

  it('rejects values outside the Date range', () => {
    expect(failure('9223372036854775807', { timeZone: tz, unit: 's' }).key).toBe('timestamp.error.outOfRange')
  })
})

describe('ISO / RFC 3339', () => {
  it('parses Z-suffixed timestamps', () => {
    const parsed = parseTimestamp('2026-12-05T12:34:56Z', { timeZone: tz })
    expect(parsed.kind).toBe('iso')
    expect(parsed.epochMs).toBe(Date.UTC(2026, 11, 5, 12, 34, 56))
  })

  it('parses explicit offsets', () => {
    const parsed = parseTimestamp('2026-12-05T20:34:56+08:00', { timeZone: 'UTC' })
    expect(parsed.epochMs).toBe(Date.UTC(2026, 11, 5, 12, 34, 56))
  })

  it('interprets offset-less wall time in the selected zone', () => {
    const parsed = parseTimestamp('2026-12-05 20:34:56', { timeZone: tz })
    expect(parsed.kind).toBe('iso')
    expect(parsed.epochMs).toBe(Date.UTC(2026, 11, 5, 12, 34, 56))
  })

  it('keeps sub-millisecond digits in nanoseconds', () => {
    const parsed = parseTimestamp('2026-12-05T12:34:56.123456789Z', { timeZone: tz })
    expect(parsed.epochMs).toBe(Date.UTC(2026, 11, 5, 12, 34, 56, 123))
    expect(parsed.epochNs).toBe(BigInt(parsed.epochMs) * 1_000_000n + 456_789n)
  })

  it('parses date-only values as midnight in the zone', () => {
    const parsed = parseTimestamp('2026-12-05', { timeZone: tz })
    expect(parsed.kind).toBe('date')
    expect(parsed.epochMs).toBe(Date.UTC(2026, 11, 4, 16))
  })

  it('rejects impossible dates and leap seconds', () => {
    expect(failure('2026-02-30').key).toBe('timestamp.error.invalidDate')
    expect(failure('2026-02-29').key).toBe('timestamp.error.invalidDate')
    expect(parseTimestamp('2024-02-29T23:59:59Z', { timeZone: tz }).kind).toBe('iso')
    expect(failure('2026-12-05T23:59:60Z').key).toBe('timestamp.error.leapSecond')
    expect(failure('2026-12-05T24:00:00Z').key).toBe('timestamp.error.invalidTime')
  })
})

describe('other shapes', () => {
  it('parses time-only input against today in the zone', () => {
    const parsed = parseTimestamp('08:30:00', { timeZone: tz })
    expect(parsed.kind).toBe('time')
    const fields = getWallClock(parsed.epochMs, tz)
    expect(fields.hour).toBe(8)
    expect(fields.minute).toBe(30)
  })

  it('parses RFC 2822', () => {
    const parsed = parseTimestamp('Sat, 05 Dec 2026 20:34:56 +0800', { timeZone: tz })
    expect(parsed.kind).toBe('rfc2822')
    expect(parsed.epochMs).toBe(Date.UTC(2026, 11, 5, 12, 34, 56))
  })

  it('parses HTTP-date', () => {
    const parsed = parseTimestamp('Sat, 05 Dec 2026 12:34:56 GMT', { timeZone: tz })
    expect(parsed.kind).toBe('http')
    expect(parsed.epochMs).toBe(Date.UTC(2026, 11, 5, 12, 34, 56))
  })

  it('rejects garbage', () => {
    expect(failure('').key).toBe('timestamp.error.empty')
    expect(failure('hello world').key).toBe('timestamp.error.unrecognized')
    expect(failure('2026/12/05').key).toBe('timestamp.error.unrecognized')
  })
})
