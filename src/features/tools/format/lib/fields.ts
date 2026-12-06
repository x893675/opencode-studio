import { parseTree, type Node, type ParseError } from 'jsonc-parser'
import { positionAt } from './jsonc'

/**
 * 字段索引：把 JSON / JSONC 里的每个键拍平成 `limits.maxTabs`、`features[0]` 这样的路径，
 * 带键在文档里的偏移与行号，供「字段跳转」用。
 *
 * 树来自 jsonc-parser 的 parseTree（注释、尾逗号都能过），只在打开菜单时建一次，
 * 不进按键路径。
 */

export interface FieldEntry {
  /** 完整路径，如 `limits.maxTabs` 或 `features[0].name` */
  path: string
  /** 最后一段键名 */
  key: string
  /** 1 起的行号 */
  line: number
  /** 键在文档中的区间（含引号），用于选中 */
  from: number
  to: number
}

export interface FieldIndex {
  fields: FieldEntry[]
  /** 匹配到的字段总数（可能大于 fields.length） */
  total: number
  truncated: boolean
}

/** 列表上限：几万个路径一次性画出来既慢也没意义，靠搜索收敛 */
export const MAX_FIELDS = 2000

const EMPTY_INDEX: FieldIndex = { fields: [], total: 0, truncated: false }

export function emptyFieldIndex(): FieldIndex {
  return EMPTY_INDEX
}

export function buildFieldIndex(text: string, format: 'json' | 'jsonc'): FieldIndex {
  if (!text.trim()) return EMPTY_INDEX

  const errors: ParseError[] = []
  const tree = parseTree(text, errors, {
    allowTrailingComma: format === 'jsonc',
    disallowComments: format === 'json',
  })
  // 有语法错时路径不可信，宁可不列
  if (!tree || errors.length > 0) return EMPTY_INDEX

  const fields: FieldEntry[] = []
  let total = 0

  const visit = (node: Node, parent: string) => {
    if (node.type === 'object') {
      for (const child of node.children ?? []) {
        if (child.type !== 'property') continue
        const keyNode = child.children?.[0]
        const valueNode = child.children?.[1]
        if (!keyNode || typeof keyNode.value !== 'string') continue

        const key: string = keyNode.value
        const path = parent ? `${parent}.${key}` : key
        total++
        if (fields.length < MAX_FIELDS) {
          fields.push({
            path,
            key,
            line: positionAt(text, keyNode.offset).line,
            from: keyNode.offset,
            to: keyNode.offset + keyNode.length,
          })
        }
        if (valueNode) visit(valueNode, path)
      }
      return
    }

    if (node.type === 'array') {
      ;(node.children ?? []).forEach((child, index) => visit(child, `${parent}[${index}]`))
    }
  }

  visit(tree, '')
  return { fields, total, truncated: total > fields.length }
}
