import { DataFormatError } from './error'

/**
 * JSON 字符串转义 / 还原。
 *
 * 「转义」= 把任意文本变成一个带引号的 JSON 字符串字面量（换行变 `\n`、引号变 `\"`）；
 * 「还原」= 反过来，尽量吃下三种常见输入：完整的 `"..."` 字面量、丢了外层引号的裸串、
 * 日志里整段被转义的 `{\"a\":1}`。
 */

const SIMPLE_ESCAPES: Record<string, string> = {
  '"': '"',
  "'": "'",
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
}

/** `JSON.stringify` 的默认行为：非 ASCII 原样保留，不转成 \uXXXX */
export function escapeJsonString(text: string): string {
  return JSON.stringify(text)
}

export interface UnescapeResult {
  text: string
  /** 输入没有外层引号，按裸转义串处理 */
  bare: boolean
  /** 无法识别的转义序列数量，原样保留 */
  unknown: number
}

export function unescapeJsonString(raw: string): UnescapeResult {
  const trimmed = raw.trim()
  if (!trimmed) throw new DataFormatError('json', '没有可还原的内容')

  if (trimmed.startsWith('"')) {
    if (trimmed.length < 2 || !trimmed.endsWith('"')) {
      throw new DataFormatError('json', '字符串缺少闭合的双引号')
    }
    let value: unknown
    try {
      value = JSON.parse(trimmed)
    } catch {
      throw new DataFormatError('json', '不是合法的 JSON 字符串字面量')
    }
    if (typeof value !== 'string') throw new DataFormatError('json', '不是 JSON 字符串')
    return { text: value, bare: false, unknown: 0 }
  }

  const manual = manualUnescape(trimmed)
  return { text: manual.text, bare: true, unknown: manual.unknown }
}

/**
 * 裸串的兜底还原。
 *
 * 不包一层引号再 `JSON.parse`：裸串里常有未转义的双引号（同一个 JSON 文档被按行
 * 转义后粘出来），包引号会直接失败。这里只认已知转义，其余原样保留并计数。
 */
function manualUnescape(text: string): { text: string; unknown: number } {
  let unknown = 0
  const value = text.replace(/\\(u[0-9a-fA-F]{4}|[\s\S])/g, (match, token: string) => {
    if (token.length === 5 && token[0] === 'u') {
      // 代理对是两个 \uXXXX，逐段还原后 JS 会自动合并成一个码位
      return String.fromCharCode(Number.parseInt(token.slice(1), 16))
    }
    const simple = SIMPLE_ESCAPES[token]
    if (simple !== undefined) return simple
    unknown++
    return match
  })
  return { text: value, unknown }
}
