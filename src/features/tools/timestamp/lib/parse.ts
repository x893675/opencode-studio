import { getWallClock, utcFromFields, wallClockToEpochMs } from './timezone'

export type EpochUnit = 's' | 'ms' | 'us' | 'ns'
export type InstantKind = 'epoch' | 'iso' | 'date' | 'time' | 'rfc2822' | 'http'

export class TimestampError extends Error {
  /** i18n key（timestamp.error.*） */
  readonly key: string
  readonly detail?: string

  constructor(key: string, detail?: string) {
    super(key)
    this.name = 'TimestampError'
    this.key = key
    this.detail = detail
  }
}

export interface ParsedInstant {
  epochMs: number
  /** 纳秒精度；Date 只能表示毫秒，纳秒部分单独保留 */
  epochNs: bigint
  kind: InstantKind
  /** epoch 输入时识别出的单位 */
  unit?: EpochUnit
  /** 输入精度高于毫秒：日期渲染只能到毫秒 */
  truncated: boolean
  /** 落在夏令时缺口，结果已向后顺延 */
  gap: boolean
  /** 夏令时重叠，结果取第一次 */
  ambiguous: boolean
  secondEpochMs?: number
}

const UNIT_FACTOR_NS: Record<EpochUnit, bigint> = {
  s: 1_000_000_000n,
  ms: 1_000_000n,
  us: 1_000n,
  ns: 1n,
}

const MAX_DATE_MS = 8.64e15

const ISO_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?(Z|[+-]\d{2}:?\d{2})?$/
const TIME_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/
const EPOCH_PATTERN = /^-?\d{1,19}$/
const DECIMAL_SECONDS_PATTERN = /^-?\d+\.\d{1,9}$/
const RFC2822_PATTERN =
  /^(?:[A-Za-z]{3},\s*)?\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{2}:\d{2}(?::\d{2})?\s+(?:[+-]\d{4}|GMT|UTC)$/
const HTTP_DATE_PATTERN = /^[A-Za-z]{3},\s*\d{2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{2}:\d{2}:\d{2}\s+GMT$/

export function detectEpochUnit(digits: string): EpochUnit {
  const length = digits.replace('-', '').length
  if (length <= 10) return 's'
  if (length <= 13) return 'ms'
  if (length <= 16) return 'us'
  return 'ns'
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
    return leap ? 29 : 28
  }
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
}

function assertFields(fields: {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}): void {
  if (fields.month < 1 || fields.month > 12) throw new TimestampError('timestamp.error.invalidDate')
  if (fields.day < 1 || fields.day > daysInMonth(fields.year, fields.month)) {
    throw new TimestampError('timestamp.error.invalidDate')
  }
  // JS Date 没有闰秒：明确拒绝，而不是悄悄进位
  if (fields.second > 59) throw new TimestampError('timestamp.error.leapSecond')
  if (fields.hour > 23 || fields.minute > 59) throw new TimestampError('timestamp.error.invalidTime')
  if (fields.year < 1) throw new TimestampError('timestamp.error.invalidDate')
}

function fractionToNs(fraction: string | undefined): bigint {
  if (!fraction) return 0n
  return BigInt(fraction.padEnd(9, '0').slice(0, 9))
}

function assertRange(epochMs: number): void {
  if (!Number.isFinite(epochMs) || Math.abs(epochMs) > MAX_DATE_MS) {
    throw new TimestampError('timestamp.error.outOfRange')
  }
}

function offsetMinutes(offset: string): number {
  if (offset === 'Z') return 0
  const sign = offset.startsWith('-') ? -1 : 1
  const clean = offset.slice(1).replace(':', '')
  const hours = Number(clean.slice(0, 2))
  const minutes = Number(clean.slice(2, 4))
  if (hours > 23 || minutes > 59) throw new TimestampError('timestamp.error.invalidOffset')
  return sign * (hours * 60 + minutes)
}

export interface ParseOptions {
  /** 无时区信息时按这个时区解释 */
  timeZone: string
  /** 显式指定 epoch 单位（覆盖按位数识别） */
  unit?: EpochUnit
}

export function parseTimestamp(rawInput: string, options: ParseOptions): ParsedInstant {
  const input = rawInput.trim()
  if (!input) throw new TimestampError('timestamp.error.empty')

  // 1. 纯整数：按位数识别单位（可被显式覆盖）
  if (EPOCH_PATTERN.test(input) && !options.unit) {
    const unit = detectEpochUnit(input)
    return fromEpoch(input, unit)
  }
  if (EPOCH_PATTERN.test(input) && options.unit) {
    return fromEpoch(input, options.unit)
  }

  // 2. 小数秒（1796476496.789）
  if (DECIMAL_SECONDS_PATTERN.test(input)) {
    const negative = input.startsWith('-')
    const [integerPart, fractionPart] = input.replace('-', '').split('.')
    const ns = BigInt(integerPart) * 1_000_000_000n + fractionToNs(fractionPart)
    const signed = negative ? -ns : ns
    const epochMs = Number(signed / 1_000_000n)
    assertRange(epochMs)
    return {
      epochMs,
      epochNs: signed,
      kind: 'epoch',
      unit: 's',
      truncated: false,
      gap: false,
      ambiguous: false,
    }
  }

  // 3. ISO 8601 / RFC 3339（可带偏移，也可只写日期）
  const iso = ISO_PATTERN.exec(input)
  if (iso) {
    const [, year, month, day, hour, minute, second, fraction, offset] = iso
    const fields = {
      year: Number(year),
      month: Number(month),
      day: Number(day),
      hour: hour === undefined ? 0 : Number(hour),
      minute: minute === undefined ? 0 : Number(minute),
      second: second === undefined ? 0 : Number(second),
    }
    assertFields(fields)

    const fractionNs = fractionToNs(fraction)
    let epochMs: number
    let gap = false
    let ambiguous = false
    let secondEpochMs: number | undefined

    if (offset) {
      epochMs = utcFromFields({ ...fields, millisecond: 0 }) - offsetMinutes(offset) * 60_000
    } else {
      const wall = wallClockToEpochMs({ ...fields, millisecond: 0 }, options.timeZone)
      epochMs = wall.epochMs
      gap = wall.gap
      ambiguous = wall.ambiguous
      secondEpochMs = wall.secondEpochMs
    }

    // Date 只到毫秒：把小数秒的前三位并进 epochMs，日期渲染才带 .123
    const baseMs = epochMs
    epochMs = baseMs + Number(fractionNs / 1_000_000n)
    assertRange(epochMs)
    const isDateOnly = hour === undefined
    return {
      epochMs,
      epochNs: BigInt(baseMs) * 1_000_000n + fractionNs,
      kind: isDateOnly ? 'date' : 'iso',
      truncated: false,
      gap,
      ambiguous,
      secondEpochMs,
    }
  }

  // 4. 只有时间：用目标时区的「今天」
  const timeOnly = TIME_PATTERN.exec(input)
  if (timeOnly) {
    const today = getWallClock(Date.now(), options.timeZone)
    const fields = {
      year: today.year,
      month: today.month,
      day: today.day,
      hour: Number(timeOnly[1]),
      minute: Number(timeOnly[2]),
      second: timeOnly[3] === undefined ? 0 : Number(timeOnly[3]),
    }
    assertFields(fields)
    const wall = wallClockToEpochMs({ ...fields, millisecond: 0 }, options.timeZone)
    const fractionNs = fractionToNs(timeOnly[4])
    const epochMs = wall.epochMs + Number(fractionNs / 1_000_000n)
    assertRange(epochMs)
    return {
      epochMs,
      epochNs: BigInt(wall.epochMs) * 1_000_000n + fractionNs,
      kind: 'time',
      truncated: false,
      gap: wall.gap,
      ambiguous: wall.ambiguous,
      secondEpochMs: wall.secondEpochMs,
    }
  }

  // 5. RFC 2822 / HTTP-date：形状受限后再交给 Date.parse，避免宽松解析吃掉乱码
  if (HTTP_DATE_PATTERN.test(input) || RFC2822_PATTERN.test(input)) {
    const parsed = Date.parse(input)
    if (Number.isNaN(parsed)) throw new TimestampError('timestamp.error.unrecognized')
    assertRange(parsed)
    return {
      epochMs: parsed,
      epochNs: BigInt(parsed) * 1_000_000n,
      kind: HTTP_DATE_PATTERN.test(input) ? 'http' : 'rfc2822',
      truncated: false,
      gap: false,
      ambiguous: false,
    }
  }

  throw new TimestampError('timestamp.error.unrecognized')
}

function fromEpoch(digits: string, unit: EpochUnit): ParsedInstant {
  const value = BigInt(digits)
  const epochNs = value * UNIT_FACTOR_NS[unit]
  const epochMs = Number(epochNs / 1_000_000n)
  assertRange(epochMs)
  return {
    epochMs,
    epochNs,
    kind: 'epoch',
    unit,
    truncated: unit === 'us' || unit === 'ns',
    gap: false,
    ambiguous: false,
  }
}
