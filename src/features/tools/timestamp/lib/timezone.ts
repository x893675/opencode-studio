/**
 * 时区工具：只依赖 Intl + Date，不引入日期库。
 *
 * 关键点：Intl 只能「把瞬时渲染成某时区的墙上时间」，反过来（墙上时间 → 瞬时）
 * 需要两遍试探，并单独处理夏令时缺口 / 重叠。
 */

export interface WallClockFields {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  millisecond: number
}

export interface WallClockResult {
  epochMs: number
  /** 该墙上时间落在夏令时缺口里（不存在），结果已向后顺延 */
  gap: boolean
  /** 该墙上时间出现两次（夏令时重叠），结果取第一次 */
  ambiguous: boolean
  /** 重叠时的第二次瞬时（仅 ambiguous 为 true 时有值） */
  secondEpochMs?: number
}

/** Date.UTC 会把 0–99 年当成 1900+，这里用 setUTCFullYear 规避 */
export function utcFromFields(fields: WallClockFields): number {
  const date = new Date(0)
  date.setUTCFullYear(fields.year, fields.month - 1, fields.day)
  date.setUTCHours(fields.hour, fields.minute, fields.second, fields.millisecond)
  return date.getTime()
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatterCache.set(timeZone, formatter)
  }
  return formatter
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** 该瞬时在目标时区的偏移（毫秒，东区为正） */
export function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs))
  const map: Record<string, number> = {}
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = Number(part.value)
  }
  // 偏移是整分钟级的，先把毫秒对齐到秒，避免把 ms 混进差值
  const aligned = utcMs - (((utcMs % 1000) + 1000) % 1000)
  const asUtc = utcFromFields({
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour,
    minute: map.minute,
    second: map.second,
    millisecond: 0,
  })
  return asUtc - aligned
}

/** 瞬时 → 目标时区的墙上时间字段 */
export function getWallClock(utcMs: number, timeZone: string): WallClockFields {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs))
  const map: Record<string, number> = {}
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = Number(part.value)
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour,
    minute: map.minute,
    second: map.second,
    millisecond: ((utcMs % 1000) + 1000) % 1000,
  }
}

/** 偏移的 `±HH:MM` 形式 */
export function formatOffset(offsetMs: number): string {
  const sign = offsetMs < 0 ? '-' : '+'
  const totalMinutes = Math.round(Math.abs(offsetMs) / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${sign}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function sameWallClock(a: WallClockFields, b: WallClockFields): boolean {
  return (
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.hour === b.hour &&
    a.minute === b.minute &&
    a.second === b.second &&
    a.millisecond === b.millisecond
  )
}

/**
 * 墙上时间 → 瞬时（两遍法）。
 *
 * - 正常时间：第一遍就命中；
 * - 夏令时重叠：两个候选都合法，默认取第一次（DST），同时给出第二次；
 * - 夏令时缺口：两个候选渲染回来都对不上，结果向后顺延到跳变之后并标记 gap。
 */
export function wallClockToEpochMs(fields: WallClockFields, timeZone: string): WallClockResult {
  const guess = utcFromFields(fields)

  // 取跳变前后两侧的偏移各算一个候选：只做「用 guess 处的偏移猜一次」的两遍法
  // 在夏令时重叠时会两次拿到同一个偏移，识别不出「出现两次」。
  const dayMs = 86_400_000
  const offsets = [
    getTimeZoneOffsetMs(guess, timeZone),
    getTimeZoneOffsetMs(guess - dayMs, timeZone),
    getTimeZoneOffsetMs(guess + dayMs, timeZone),
  ]
  const candidates = [...new Set(offsets.map(offset => guess - offset))].sort((a, b) => a - b)

  const matching = candidates.filter(candidate => sameWallClock(getWallClock(candidate, timeZone), fields))

  if (matching.length === 1) {
    return { epochMs: matching[0], gap: false, ambiguous: false }
  }
  if (matching.length > 1) {
    return {
      epochMs: matching[0],
      gap: false,
      ambiguous: true,
      secondEpochMs: matching[matching.length - 1],
    }
  }

  // 缺口：顺延到跳变之后（与 Temporal 的 'compatible' 行为一致）
  return { epochMs: candidates[candidates.length - 1], gap: true, ambiguous: false }
}

const FALLBACK_TIME_ZONES = [
  'UTC',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Kolkata',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Moscow',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Australia/Sydney',
  'Pacific/Auckland',
]

let timeZoneCache: string[] | null = null

export function listTimeZones(): string[] {
  if (timeZoneCache) return timeZoneCache
  const local = browserTimeZone()
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.(
      'timeZone',
    )
    if (supported && supported.length > 0) {
      timeZoneCache = ['UTC', ...supported.filter(zone => zone !== 'UTC')]
      return timeZoneCache
    }
  } catch {
    // 老环境没有 supportedValuesOf，退回内置列表
  }
  timeZoneCache = [...new Set([local, ...FALLBACK_TIME_ZONES])]
  return timeZoneCache
}
