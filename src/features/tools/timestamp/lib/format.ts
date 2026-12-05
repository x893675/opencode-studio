import { formatOffset, getTimeZoneOffsetMs, getWallClock, type WallClockFields } from './timezone'
import type { ParsedInstant } from './parse'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface TimestampOutput {
  /** 稳定的行 id（测试与复制按钮用） */
  id: string
  /** i18n key（timestamp.rows.*） */
  labelKey: string
  value: string
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

function wallDate(fields: WallClockFields): Date {
  const date = new Date(0)
  date.setUTCFullYear(fields.year, fields.month - 1, fields.day)
  date.setUTCHours(0, 0, 0, 0)
  return date
}

export function formatDateOnly(fields: WallClockFields): string {
  return `${fields.year}-${pad(fields.month)}-${pad(fields.day)}`
}

export function formatTimeOnly(fields: WallClockFields, withMs = true): string {
  const base = `${pad(fields.hour)}:${pad(fields.minute)}:${pad(fields.second)}`
  return withMs ? `${base}.${pad(fields.millisecond, 3)}` : base
}

/** 目标时区的墙上时间 `YYYY-MM-DD HH:mm:ss.SSS` */
export function formatWall(fields: WallClockFields): string {
  return `${formatDateOnly(fields)} ${formatTimeOnly(fields)}`
}

export function formatIsoUtc(epochMs: number): string {
  return new Date(epochMs).toISOString()
}

/** RFC 3339：目标时区的墙上时间 + 偏移 */
export function formatRfc3339(epochMs: number, fields: WallClockFields, timeZone: string): string {
  const offset = formatOffset(getTimeZoneOffsetMs(epochMs, timeZone))
  return `${formatDateOnly(fields)}T${formatTimeOnly(fields)}${offset}`
}

/** RFC 2822：英文星期/月份缩写 + 数字偏移 */
export function formatRfc2822(fields: WallClockFields, offsetMs: number): string {
  const date = wallDate(fields)
  const weekday = WEEKDAYS[date.getUTCDay()]
  const month = MONTHS[fields.month - 1]
  const offset = formatOffset(offsetMs).replace(':', '')
  return `${weekday}, ${pad(fields.day)} ${month} ${fields.year} ${pad(fields.hour)}:${pad(
    fields.minute,
  )}:${pad(fields.second)} ${offset}`
}

export function formatHttpDate(epochMs: number): string {
  return new Date(epochMs).toUTCString()
}

export function dayOfYear(fields: WallClockFields): number {
  const start = Date.UTC(fields.year, 0, 1)
  const current = Date.UTC(fields.year, fields.month - 1, fields.day)
  return Math.floor((current - start) / 86_400_000) + 1
}

/** ISO 8601 周：返回 { year, week }，跨年周归属用「包含周四的那一周」判定 */
export function isoWeek(fields: WallClockFields): { year: number; week: number } {
  const date = wallDate(fields)
  const day = date.getUTCDay() || 7
  // 移到本周周四
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const isoYear = date.getUTCFullYear()
  const yearStart = new Date(0)
  yearStart.setUTCFullYear(isoYear, 0, 1)
  yearStart.setUTCHours(0, 0, 0, 0)
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return { year: isoYear, week }
}

function divFloor(value: bigint, divisor: bigint): bigint {
  const quotient = value / divisor
  const remainder = value % divisor
  // BigInt 除法向零截断；Unix 时间戳习惯向下取整
  if (remainder !== 0n && value < 0n) return quotient - 1n
  return quotient
}

function relativeTime(epochMs: number, nowMs: number, locale: string): string {
  const diffSeconds = Math.round((epochMs - nowMs) / 1000)
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const abs = Math.abs(diffSeconds)
  if (abs < 60) return formatter.format(diffSeconds, 'second')
  if (abs < 3600) return formatter.format(Math.round(diffSeconds / 60), 'minute')
  if (abs < 86_400) return formatter.format(Math.round(diffSeconds / 3600), 'hour')
  if (abs < 86_400 * 30) return formatter.format(Math.round(diffSeconds / 86_400), 'day')
  if (abs < 86_400 * 365) return formatter.format(Math.round(diffSeconds / (86_400 * 30)), 'month')
  return formatter.format(Math.round(diffSeconds / (86_400 * 365)), 'year')
}

export function buildTimestampOutputs(
  instant: ParsedInstant,
  timeZone: string,
  options: { now?: number; locale?: string } = {},
): TimestampOutput[] {
  const now = options.now ?? Date.now()
  const locale = options.locale ?? 'zh-CN'
  const fields = getWallClock(instant.epochMs, timeZone)
  const localFields = getWallClock(instant.epochMs, Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const offset = getTimeZoneOffsetMs(instant.epochMs, timeZone)
  const week = isoWeek(fields)
  const weekday = WEEKDAYS[wallDate(fields).getUTCDay()]

  return [
    {
      id: 'unixSeconds',
      labelKey: 'timestamp.rows.unixSeconds',
      value: divFloor(instant.epochNs, 1_000_000_000n).toString(),
    },
    {
      id: 'unixMillis',
      labelKey: 'timestamp.rows.unixMillis',
      value: divFloor(instant.epochNs, 1_000_000n).toString(),
    },
    { id: 'unixMicros', labelKey: 'timestamp.rows.unixMicros', value: divFloor(instant.epochNs, 1_000n).toString() },
    { id: 'unixNanos', labelKey: 'timestamp.rows.unixNanos', value: instant.epochNs.toString() },
    { id: 'isoUtc', labelKey: 'timestamp.rows.isoUtc', value: formatIsoUtc(instant.epochMs) },
    { id: 'rfc3339', labelKey: 'timestamp.rows.rfc3339', value: formatRfc3339(instant.epochMs, fields, timeZone) },
    { id: 'rfc2822', labelKey: 'timestamp.rows.rfc2822', value: formatRfc2822(fields, offset) },
    { id: 'httpDate', labelKey: 'timestamp.rows.httpDate', value: formatHttpDate(instant.epochMs) },
    { id: 'local', labelKey: 'timestamp.rows.local', value: formatWall(localFields) },
    { id: 'targetZone', labelKey: 'timestamp.rows.targetZone', value: `${formatWall(fields)} ${formatOffset(offset)}` },
    { id: 'dateOnly', labelKey: 'timestamp.rows.dateOnly', value: formatDateOnly(fields) },
    { id: 'timeOnly', labelKey: 'timestamp.rows.timeOnly', value: formatTimeOnly(fields) },
    {
      id: 'calendar',
      labelKey: 'timestamp.rows.calendar',
      value: `${weekday} · D${dayOfYear(fields)} · W${pad(week.week)}/${week.year}`,
    },
    { id: 'relative', labelKey: 'timestamp.rows.relative', value: relativeTime(instant.epochMs, now, locale) },
  ]
}
