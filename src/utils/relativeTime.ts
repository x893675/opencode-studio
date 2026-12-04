// ============================================
// relativeTime — 侧栏用的本地化相对时间
//
// Intl.RelativeTimeFormat 自带语言处理，避免在列表面板里堆 if/else
// 和手写「x 分钟前」。格式化器按语言缓存（构造有开销）。
// ============================================

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY
const MONTH = 30 * DAY
const YEAR = 365 * DAY

const formatters = new Map<string, Intl.RelativeTimeFormat>()

function formatter(locale: string): Intl.RelativeTimeFormat {
  let instance = formatters.get(locale)
  if (!instance) {
    instance = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    formatters.set(locale, instance)
  }
  return instance
}

/**
 * 相对时间（过去）。
 *
 * @param timestamp epoch ms
 * @param locale  i18n.language（如 zh-CN / en）
 * @param now      可注入，便于测试
 */
export function relativeTime(timestamp: number, locale: string, now = Date.now()): string {
  if (!timestamp) return ''
  const diff = Math.max(0, now - timestamp)
  const format = formatter(locale)

  if (diff < MINUTE) return format.format(0, 'second')
  if (diff < HOUR) return format.format(-Math.floor(diff / MINUTE), 'minute')
  if (diff < DAY) return format.format(-Math.floor(diff / HOUR), 'hour')
  if (diff < 2 * DAY) return format.format(-1, 'day')
  if (diff < WEEK) return format.format(-Math.floor(diff / DAY), 'day')
  if (diff < MONTH) return format.format(-Math.floor(diff / WEEK), 'week')
  if (diff < YEAR) return format.format(-Math.floor(diff / MONTH), 'month')
  return format.format(-Math.floor(diff / YEAR), 'year')
}
