/**
 * JSON 语法错误定位。
 *
 * 新版 V8 的 `JSON.parse` 报错不再带 `position N`（只给一段片段），浏览器之间
 * 也不一致，所以这里用一个最小递归下降扫描器兜底：找到第一个出错的下标，
 * 再由调用方换算成行列。
 */

class ScanError extends Error {
  readonly index: number

  constructor(message: string, index: number) {
    super(message)
    this.index = index
  }
}

function isWhitespace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r'
}

function skipWhitespace(text: string, index: number): number {
  let cursor = index
  while (cursor < text.length && isWhitespace(text[cursor])) cursor++
  return cursor
}

function parseString(text: string, index: number): number {
  let cursor = index + 1
  while (cursor < text.length) {
    const char = text[cursor]
    if (char === '"') return cursor + 1
    if (char === '\\') {
      const escape = text[cursor + 1]
      if (escape === undefined) throw new ScanError('字符串在转义符后结束', cursor)
      if (escape === 'u') {
        const hex = text.slice(cursor + 2, cursor + 6)
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new ScanError('无效的 \\u 转义', cursor)
        cursor += 6
        continue
      }
      if (!'"\\/bfnrt'.includes(escape)) throw new ScanError(`无效的转义 \\${escape}`, cursor)
      cursor += 2
      continue
    }
    if (char.charCodeAt(0) < 0x20) throw new ScanError('字符串中不允许未转义的控制字符', cursor)
    cursor++
  }
  throw new ScanError('字符串没有闭合', index)
}

const NUMBER_PATTERN = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y

function parseNumber(text: string, index: number): number {
  NUMBER_PATTERN.lastIndex = index
  const match = NUMBER_PATTERN.exec(text)
  if (!match || match.index !== index) throw new ScanError('无效的数字', index)
  return index + match[0].length
}

function parseLiteral(text: string, index: number, literal: string): number {
  if (text.startsWith(literal, index)) return index + literal.length
  throw new ScanError(`无效的字面量（期望 ${literal}）`, index)
}

function parseValue(text: string, index: number): number {
  const cursor = skipWhitespace(text, index)
  const char = text[cursor]
  if (char === undefined) throw new ScanError('意外的输入结束', cursor)
  if (char === '"') return parseString(text, cursor)
  if (char === '{') return parseObject(text, cursor)
  if (char === '[') return parseArray(text, cursor)
  if (char === 't') return parseLiteral(text, cursor, 'true')
  if (char === 'f') return parseLiteral(text, cursor, 'false')
  if (char === 'n') return parseLiteral(text, cursor, 'null')
  if (char === '-' || (char >= '0' && char <= '9')) return parseNumber(text, cursor)
  throw new ScanError(`意外的字符 ${JSON.stringify(char)}`, cursor)
}

function parseObject(text: string, index: number): number {
  let cursor = skipWhitespace(text, index + 1)
  if (text[cursor] === '}') return cursor + 1

  for (;;) {
    cursor = skipWhitespace(text, cursor)
    if (text[cursor] !== '"') throw new ScanError('对象的键必须是字符串', cursor)
    cursor = parseString(text, cursor)
    cursor = skipWhitespace(text, cursor)
    if (text[cursor] !== ':') throw new ScanError('键后缺少冒号', cursor)
    cursor = parseValue(text, cursor + 1)
    cursor = skipWhitespace(text, cursor)
    if (text[cursor] === ',') {
      cursor = skipWhitespace(text, cursor + 1)
      continue
    }
    if (text[cursor] === '}') return cursor + 1
    throw new ScanError('对象缺少逗号或右花括号', cursor)
  }
}

function parseArray(text: string, index: number): number {
  let cursor = skipWhitespace(text, index + 1)
  if (text[cursor] === ']') return cursor + 1

  for (;;) {
    cursor = parseValue(text, cursor)
    cursor = skipWhitespace(text, cursor)
    if (text[cursor] === ',') {
      cursor = skipWhitespace(text, cursor + 1)
      continue
    }
    if (text[cursor] === ']') return cursor + 1
    throw new ScanError('数组缺少逗号或右方括号', cursor)
  }
}

/** 返回第一个语法错误的下标；文本合法（或扫描器无法判断）时返回 null */
export function locateJsonError(text: string): { index: number; message: string } | null {
  try {
    let cursor = parseValue(text, 0)
    cursor = skipWhitespace(text, cursor)
    if (cursor < text.length) {
      return { index: cursor, message: '值结束后还有多余内容' }
    }
    return null
  } catch (error) {
    if (error instanceof ScanError) return { index: error.index, message: error.message }
    return null
  }
}
