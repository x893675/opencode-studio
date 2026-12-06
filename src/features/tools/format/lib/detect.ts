import { parseJsonText } from './jsonc'

const TOML_TABLE_LINE = /^\s*\[\[?[^\]]+\]\]?\s*$/m
const TOML_KEY_LINE = /^\s*[A-Za-z0-9_"'.-]+\s*=/m
const YAML_KEY_LINE = /^\s*[A-Za-z0-9_"'.-]+\s*:(?:\s|$)/m

/** JSONC 只在这两种标记出现时才值得再解析一遍，避免每个按键都全文 parse 两次 */
const COMMENT_LIKE = /\/[/*]/
const TRAILING_COMMA_LIKE = /,\s*[}\]]/

export type DataFormat = 'json' | 'jsonc' | 'yaml' | 'toml'

export const DATA_FORMATS: DataFormat[] = ['json', 'jsonc', 'yaml', 'toml']

function parsesAs(text: string, format: 'json' | 'jsonc'): boolean {
  try {
    parseJsonText(text, format)
    return true
  } catch {
    return false
  }
}

/**
 * `{`/`[` 开头且后面直接跟引号、数字、`t/f/n` 这类 JSON 值起始字符：更像「写坏了的 JSON」，
 * 而不是 YAML 的流式写法（`{a: 1}` 这种键没有引号）。判错方向决定了报错文案有没有用。
 */
const JSON_SHAPED = /^\s*[[{]\s*["\]}[0-9tfn-]/

/**
 * 输入格式嗅探。
 *
 * 顺序是有意的：先试严格 JSON（最严格、误判代价最小），再看是否带注释 / 尾逗号
 * （那就是 JSONC），然后看 TOML 的结构特征（`[table]` / `key = value`），最后落到 YAML。
 * 调用方仍可手动覆盖，嗅探只负责给出默认值。
 */
export function detectFormat(text: string): DataFormat {
  const trimmed = text.trim()
  if (!trimmed) return 'json'

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    if (parsesAs(trimmed, 'json')) return 'json'
    // 只有真的出现注释或尾逗号才试 JSONC：坏掉的 JSON 别被误报成 JSONC
    if ((COMMENT_LIKE.test(trimmed) || TRAILING_COMMA_LIKE.test(trimmed)) && parsesAs(trimmed, 'jsonc')) {
      return 'jsonc'
    }
    // 明显是 JSON 的形状却解析不了：仍按 JSON 报错，行列比一句 YAML 的流式错误有用得多
    if (JSON_SHAPED.test(trimmed)) return 'json'
    // 否则可能是 YAML 的流式写法，继续往下判断
  }

  if (TOML_TABLE_LINE.test(trimmed)) return 'toml'
  if (TOML_KEY_LINE.test(trimmed) && !YAML_KEY_LINE.test(trimmed)) return 'toml'

  return 'yaml'
}
