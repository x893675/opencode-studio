const TOML_TABLE_LINE = /^\s*\[\[?[^\]]+\]\]?\s*$/m
const TOML_KEY_LINE = /^\s*[A-Za-z0-9_"'.-]+\s*=/m
const YAML_KEY_LINE = /^\s*[A-Za-z0-9_"'.-]+\s*:(?:\s|$)/m

export type DataFormat = 'json' | 'yaml' | 'toml'

export const DATA_FORMATS: DataFormat[] = ['json', 'yaml', 'toml']

/**
 * 输入格式嗅探。
 *
 * 顺序是有意的：先试 JSON（最严格、误判代价最小），再看 TOML 的结构特征
 * （`[table]` / `key = value`），最后落到 YAML。调用方仍可手动覆盖，
 * 嗅探只负责给出默认值。
 */
export function detectFormat(text: string): DataFormat {
  const trimmed = text.trim()
  if (!trimmed) return 'json'

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed)
      return 'json'
    } catch {
      // 可能是 YAML 的流式写法，继续往下判断
    }
  }

  if (TOML_TABLE_LINE.test(trimmed)) return 'toml'
  if (TOML_KEY_LINE.test(trimmed) && !YAML_KEY_LINE.test(trimmed)) return 'toml'

  return 'yaml'
}
