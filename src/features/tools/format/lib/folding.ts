import { codeFolding, foldGutter, foldKeymap, foldService } from '@codemirror/language'
import type { EditorState, Extension, Text } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'

/**
 * JSON / JSONC 折叠。
 *
 * 高亮走 Shiki，没有语法树，所以折叠范围自己算：从行尾的 `{` / `[` 往后扫到匹配的闭括号。
 * 扫描是字符串与注释感知的（`{"u":"http://a//b"}` 里的 `//` 不算注释），JSONC 直接可用，
 * 比 lezer 的 lang-json 更合适——那个根本不认注释。
 */

/** 单次折叠最多扫这么多字符：比这还大的块折起来也没意义，还能防住大文件的重复扫描 */
const MAX_SCAN_CHARS = 512 * 1024

const CODE_BRACE_OPEN = 123
const CODE_BRACKET_OPEN = 91
const CODE_BRACE_CLOSE = 125
const CODE_BRACKET_CLOSE = 93
const CODE_QUOTE = 34
const CODE_BACKSLASH = 92
const CODE_SLASH = 47
const CODE_STAR = 42
const CODE_NEWLINE = 10

/**
 * 从 `from`（开括号之后）找到匹配的闭括号下标。
 * 找不到（文本在这个窗口内没闭合）返回 null。
 */
export function findFoldEnd(text: string, from: number): number | null {
  let depth = 1
  let cursor = from
  let inString = false

  while (cursor < text.length) {
    const code = text.charCodeAt(cursor)

    if (inString) {
      if (code === CODE_BACKSLASH) {
        cursor += 2
        continue
      }
      if (code === CODE_QUOTE) inString = false
      cursor++
      continue
    }

    if (code === CODE_QUOTE) {
      inString = true
      cursor++
      continue
    }

    if (code === CODE_SLASH) {
      const next = text.charCodeAt(cursor + 1)
      if (next === CODE_SLASH) {
        cursor += 2
        while (cursor < text.length && text.charCodeAt(cursor) !== CODE_NEWLINE) cursor++
        continue
      }
      if (next === CODE_STAR) {
        cursor += 2
        while (
          cursor < text.length &&
          !(text.charCodeAt(cursor) === CODE_STAR && text.charCodeAt(cursor + 1) === CODE_SLASH)
        ) {
          cursor++
        }
        cursor += 2
        continue
      }
    }

    if (code === CODE_BRACE_OPEN || code === CODE_BRACKET_OPEN) {
      depth++
      cursor++
      continue
    }

    if (code === CODE_BRACE_CLOSE || code === CODE_BRACKET_CLOSE) {
      depth--
      if (depth === 0) return cursor
      cursor++
      continue
    }

    cursor++
  }

  return null
}

const foldTheme = EditorView.theme({
  '.cm-foldGutter .cm-gutterElement': {
    padding: '0 0.25rem 0 0.35rem',
    color: 'hsl(var(--text-500))',
    cursor: 'pointer',
  },
  '.cm-foldGutter .cm-gutterElement:hover': { color: 'hsl(var(--text-100))' },
  '.cm-foldPlaceholder': {
    margin: '0 0.25rem',
    padding: '0 0.35rem',
    border: '1px solid hsl(var(--border-200) / 0.6)',
    borderRadius: '0.3rem',
    backgroundColor: 'hsl(var(--bg-200) / 0.7)',
    color: 'hsl(var(--text-400))',
  },
})

/**
 * 折叠范围缓存。
 *
 * gutter 每次滚动/更新都会对每条可见行问一次 foldable，而扫描成本是这个块的大小；
 * 按「文档版本 + 行首」记住结果，滚动时就不会重复扫同一段。
 */
const foldCache = new WeakMap<Text, Map<number, { from: number; to: number } | null>>()

function computeFoldRange(state: EditorState, lineStart: number, lineEnd: number) {
  const line = state.sliceDoc(lineStart, lineEnd)
  const trimmed = line.trimEnd()
  const opener = trimmed[trimmed.length - 1]
  if (opener !== '{' && opener !== '[') return null

  const from = lineStart + trimmed.length
  const tail = state.doc.sliceString(from, Math.min(state.doc.length, from + MAX_SCAN_CHARS))
  const end = findFoldEnd(tail, 0)
  if (end === null) return null

  const to = from + end
  // 空块 `{}` 没有可折的内容
  if (to <= from) return null
  return { from, to }
}

function foldRangeAt(state: EditorState, lineStart: number, lineEnd: number) {
  let cache = foldCache.get(state.doc)
  if (!cache) {
    cache = new Map()
    foldCache.set(state.doc, cache)
  }
  if (cache.has(lineStart)) return cache.get(lineStart) ?? null

  const range = computeFoldRange(state, lineStart, lineEnd)
  cache.set(lineStart, range)
  return range
}

export function jsonFolding(): Extension[] {
  return [codeFolding(), foldGutter(), keymap.of(foldKeymap), foldService.of(foldRangeAt), foldTheme]
}
