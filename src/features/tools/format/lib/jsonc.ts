import { applyEdits, format, parse, printParseErrorCode, type ParseError } from 'jsonc-parser'
import type { DataFormat } from './detect'
import { DataFormatError } from './error'

/**
 * JSONC：注释 + 尾逗号的 JSON 超集。
 *
 * 解析与「保留注释的格式化」都交给 jsonc-parser（VS Code 的同一份实现）：
 * 手写 scanner 只擅长「去注释」，而保留注释的结构重写要处理行注释归属、空对象里的
 * 注释、块注释位置等一堆边界，自己写很难收敛。
 */

/** 输入里实际出现了多少处注释 / 尾逗号，用于告诉用户转换时丢了什么 */
export interface JsoncStats {
  comments: number
  trailingCommas: number
}

/** jsonc-parser 的错误码 → 中文；文案要和 `status` 里的行列一起看 */
const PARSE_ERROR_MESSAGES: Record<string, string> = {
  InvalidSymbol: '无效字符',
  InvalidNumberFormat: '无效的数字',
  PropertyNameExpected: '此处应为属性名',
  ValueExpected: '此处应为值',
  ColonExpected: '缺少冒号',
  CommaExpected: '缺少逗号',
  CloseBraceExpected: '缺少 }',
  CloseBracketExpected: '缺少 ]',
  EndOfFileExpected: '值结束后还有多余内容',
  InvalidCommentToken: '无效的注释',
  UnexpectedEndOfComment: '注释没有闭合',
  UnexpectedEndOfString: '字符串没有闭合',
  UnexpectedEndOfNumber: '数字没有写完',
  InvalidUnicode: '无效的 \\u 转义',
  InvalidEscapeCharacter: '无效的转义符',
  InvalidCharacter: '不允许的字符',
}

export function positionAt(text: string, offset: number): { line: number; column: number } {
  const head = text.slice(0, Math.max(0, Math.min(offset, text.length)))
  const lines = head.split(/\r?\n/)
  return { line: lines.length, column: lines[lines.length - 1].length + 1 }
}

/** 严格 JSON 与 JSONC 共用一个入口，差别只在是否容忍注释 / 尾逗号 */
export function parseJsonText(text: string, format: Extract<DataFormat, 'json' | 'jsonc'>): unknown {
  const errors: ParseError[] = []
  const value = parse(text, errors, {
    allowTrailingComma: format === 'jsonc',
    disallowComments: format === 'json',
    // 空输入不是合法 JSON：别让 jsonc-parser 的「空内容合法」默认值把校验变成静默通过
    allowEmptyContent: false,
  })

  if (errors.length === 0) return value

  // errors 不保证按出现顺序排；取最靠前的一处，报错才不会指到后面去
  const first = errors.reduce((a, b) => (b.offset < a.offset ? b : a))
  const code = printParseErrorCode(first.error)
  const message =
    code === 'InvalidCommentToken' && format === 'json'
      ? '严格 JSON 不允许注释，可把源格式切成 JSONC'
      : (PARSE_ERROR_MESSAGES[code] ?? `JSON 语法错误（${code}）`)
  const { line, column } = positionAt(text, first.offset)
  throw new DataFormatError(format, message, line, column)
}

/**
 * 只重排缩进，注释、尾逗号、键顺序全部原位保留。
 * jsonc-parser 的 format() 给出的是最小编辑集，不会重写字符串内容，也不会改行尾符。
 */
export function formatJsonc(text: string, indent: number): string {
  const edits = format(text, undefined, { tabSize: indent, insertSpaces: true })
  return edits.length > 0 ? applyEdits(text, edits) : text
}

/** 跳过空白与注释后的下一个有效字符下标；只做前看，不改变主扫描位置 */
function nextMeaningful(text: string, from: number): number {
  let cursor = from
  while (cursor < text.length) {
    const char = text[cursor]
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r') {
      cursor++
      continue
    }
    if (char === '/' && text[cursor + 1] === '/') {
      cursor += 2
      while (cursor < text.length && text[cursor] !== '\n') cursor++
      continue
    }
    if (char === '/' && text[cursor + 1] === '*') {
      cursor += 2
      while (cursor < text.length && !(text[cursor] === '*' && text[cursor + 1] === '/')) cursor++
      cursor += 2
      continue
    }
    return cursor
  }
  return cursor
}

/**
 * 数一遍注释与尾逗号。
 *
 * 字符串里的 `//`（比如 URL）和转义引号必须排除，所以这里仍要一个能识别字符串的小扫描器。
 */
export function countJsoncFeatures(text: string): JsoncStats {
  let comments = 0
  let trailingCommas = 0
  let index = 0
  let inString = false

  while (index < text.length) {
    const char = text[index]

    if (inString) {
      if (char === '\\') {
        index += 2
        continue
      }
      if (char === '"') inString = false
      index++
      continue
    }

    if (char === '"') {
      inString = true
      index++
      continue
    }

    if (char === '/' && text[index + 1] === '/') {
      comments++
      index += 2
      while (index < text.length && text[index] !== '\n') index++
      continue
    }

    if (char === '/' && text[index + 1] === '*') {
      comments++
      index += 2
      while (index < text.length && !(text[index] === '*' && text[index + 1] === '/')) index++
      index += 2
      continue
    }

    if (char === ',') {
      const next = nextMeaningful(text, index + 1)
      if (text[next] === '}' || text[next] === ']') trailingCommas++
    }

    index++
  }

  return { comments, trailingCommas }
}
