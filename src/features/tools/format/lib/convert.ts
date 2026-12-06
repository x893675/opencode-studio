import { parse as parseToml, stringify as stringifyToml, TomlError } from 'smol-toml'
import { parseAllDocuments, stringify as stringifyYaml } from 'yaml'
import type { DataFormat } from './detect'
import { DataFormatError } from './error'
import { countJsoncFeatures, formatJsonc, parseJsonText } from './jsonc'

export { DataFormatError }

export interface ConvertOptions {
  indent: number
  sortKeys: boolean
  /** 仅 JSON：输出单行 */
  minify: boolean
}

export interface ConvertResult {
  text: string
  /** 转换过程中的信息丢失提示（i18n key） */
  notes: string[]
}

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

function parseYaml(text: string): { value: unknown; notes: string[] } {
  const documents = parseAllDocuments(text, { prettyErrors: true, uniqueKeys: true })
  const notes: string[] = []
  if (documents.length === 0) return { value: null, notes }
  if (documents.length > 1) notes.push('format.note.multiDocument')

  const document = documents[0]
  const firstError = document.errors[0]
  if (firstError) {
    const pos = firstError.linePos?.[0]
    throw new DataFormatError('yaml', firstError.message, pos?.line, pos?.col)
  }

  return { value: document.toJS({ maxAliasCount: 100 }), notes }
}

function parseTomlText(text: string): unknown {
  try {
    return parseToml(text)
  } catch (error) {
    if (error instanceof TomlError) {
      // smol-toml 的 message 里带一段 codeblock，UI 自己有行列信息，去掉噪声
      const detail = error.message.split('\n')[0].replace(/^Invalid TOML document:\s*/, '')
      throw new DataFormatError('toml', detail, error.line, error.column)
    }
    throw new DataFormatError('toml', error instanceof Error ? error.message : String(error))
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 统一成 JSON 兼容值。
 *
 * 这里的选择是「宁可报错也不静默丢数据」：TOML 无法表示 null、JSON 无法表示
 * Date / NaN / BigInt，一旦遇到就给出明确路径，而不是悄悄变成 {}。
 */
function normalize(value: unknown, path: string, notes: Set<string>, seen: WeakSet<object>): JsonValue {
  if (value === null) return null
  switch (typeof value) {
    case 'boolean':
    case 'string':
      return value
    case 'number':
      if (!Number.isFinite(value)) throw new DataFormatError('json', `无法表示非有限数字：${path}`)
      return value
    case 'bigint':
      throw new DataFormatError('json', `无法表示 BigInt：${path}`)
    case 'undefined':
      throw new DataFormatError('json', `无法表示 undefined：${path}`)
    case 'function':
    case 'symbol':
      throw new DataFormatError('json', `无法表示 ${typeof value}：${path}`)
  }

  if (value instanceof Date) {
    notes.add('format.note.dateToString')
    return value.toISOString()
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) throw new DataFormatError('json', `循环引用：${path}`)
    seen.add(value)
    const out = value.map((item, index) => normalize(item, `${path}[${index}]`, notes, seen))
    seen.delete(value)
    return out
  }

  if (isPlainObject(value)) {
    if (seen.has(value)) throw new DataFormatError('json', `循环引用：${path}`)
    seen.add(value)
    const out: Record<string, JsonValue> = {}
    for (const [key, item] of Object.entries(value)) {
      out[key] = normalize(item, path ? `${path}.${key}` : key, notes, seen)
    }
    seen.delete(value)
    return out
  }

  throw new DataFormatError('json', `无法表示的对象：${path}`)
}

function deepSortKeys(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(deepSortKeys)
  if (isPlainObject(value)) {
    const sorted: Record<string, JsonValue> = {}
    for (const key of Object.keys(value).sort()) {
      sorted[key] = deepSortKeys(value[key] as JsonValue)
    }
    return sorted
  }
  return value
}

function serializeYamlValue(value: JsonValue, options: ConvertOptions): string {
  return stringifyYaml(options.sortKeys ? deepSortKeys(value) : value, {
    indent: options.indent,
    lineWidth: 0,
    aliasDuplicateObjects: false,
    sortMapEntries: options.sortKeys,
  })
}

function assertTomlCompatible(value: JsonValue, path = ''): void {
  if (value === null) {
    throw new DataFormatError('toml', `TOML 无法表示 null：${path || '（根）'}`)
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertTomlCompatible(item, `${path}[${index}]`))
    return
  }
  if (isPlainObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      // 对象里的 null 值在 TOML 里没有对应写法；整体为 null 同样不支持
      if (item === null) throw new DataFormatError('toml', `TOML 无法表示 null：${path ? `${path}.${key}` : key}`)
      assertTomlCompatible(item, path ? `${path}.${key}` : key)
    }
  }
}

function serializeTomlValue(value: JsonValue, options: ConvertOptions): string {
  if (!isPlainObject(value)) {
    throw new DataFormatError('toml', 'TOML 顶层必须是表（对象），无法表示顶层数组或标量')
  }
  assertTomlCompatible(value)
  try {
    return stringifyToml(options.sortKeys ? deepSortKeys(value) : value)
  } catch (error) {
    if (error instanceof TomlError) {
      throw new DataFormatError('toml', error.message.split('\n')[0].replace(/^Invalid TOML document:\s*/, ''))
    }
    throw new DataFormatError('toml', error instanceof Error ? error.message : String(error))
  }
}

/** 解析成 JSON 兼容值（校验 / 转换共用入口） */
export function parseData(format: DataFormat, text: string): { value: JsonValue; notes: string[] } {
  const notes = new Set<string>()
  let raw: unknown

  switch (format) {
    case 'json':
    case 'jsonc':
      raw = parseJsonText(text, format)
      break
    case 'yaml': {
      const parsed = parseYaml(text)
      raw = parsed.value
      parsed.notes.forEach(note => notes.add(note))
      break
    }
    case 'toml':
      raw = parseTomlText(text)
      break
  }

  const value = normalize(raw, '', notes, new WeakSet())
  return { value, notes: [...notes] }
}

export function convertData(
  source: DataFormat,
  target: DataFormat,
  text: string,
  options: ConvertOptions,
): ConvertResult {
  // JSONC → JSONC 且不改结构（不压缩、不排序）时走「保留注释的重排」：
  // 这是唯一能留下注释的路径，值不重新序列化，注释、尾逗号、键顺序原位不动
  if (source === 'jsonc' && target === 'jsonc' && !options.minify && !options.sortKeys) {
    parseJsonText(text, 'jsonc')
    const stats = countJsoncFeatures(text)
    const kept: string[] = stats.comments > 0 ? ['format.note.commentsKept'] : []
    return { text: formatJsonc(text, options.indent), notes: kept }
  }

  const { value, notes } = parseData(source, text)

  if (source === 'jsonc') {
    const stats = countJsoncFeatures(text)
    if (stats.comments > 0 || stats.trailingCommas > 0) notes.push('format.note.jsoncDropped')
  }
  if (source === 'json' && target === 'jsonc') notes.push('format.note.jsoncSameAsJson')

  const serializedValue = options.sortKeys ? deepSortKeys(value) : value

  let output: string
  switch (target) {
    case 'json':
    case 'jsonc':
      output = options.minify ? JSON.stringify(serializedValue) : JSON.stringify(serializedValue, null, options.indent)
      break
    case 'yaml':
      output = serializeYamlValue(value, options)
      break
    case 'toml':
      output = serializeTomlValue(value, options)
      break
  }

  return { text: output, notes }
}

/** 只校验不转换，返回是否有效；错误直接抛出 DataFormatError */
export function validateData(format: DataFormat, text: string): void {
  parseData(format, text)
}
