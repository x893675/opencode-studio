import type { AssistantContent, AssistantMessage, SessionMessageInfo } from '../../types/api/message'
import { contentEntries, hasVisibleText } from '../../types/api/message'
import type { ToolEntry } from './toolSummary'

export type ProcessSplit = {
  processItems: RenderItem[]
  finalItems: RenderItem[]
  hasProcess: boolean
  hasFinal: boolean
}

/** 分组选项：思考过程关闭时，推理条目要在分组阶段就剔除 */
export type ContentGroupingOptions = {
  reasoningVisible?: boolean
}

// ============================================
// 渲染条目
//
// v2 的助手内容只有 text / reasoning / tool 三类，且元素**没有 id**：
// 稳定 id 一律由 `contentEntries()` 按官方算法派生
// （text/reasoning 用 `${message.id}:${type}:${perKindOrdinal}`，tool 用 `content.id`）。
// ============================================

/** 派生 id + 原生内容 */
export type RenderItem =
  | { type: 'single'; id: string; content: Exclude<AssistantContent, { type: 'tool' }> }
  | { type: 'tool-group'; tools: ToolEntry[] }

/**
 * 把 render items 拆成「过程」和「最终回答」。
 * 最终回答 = 消息中最后一段连续 text。
 * reasoning / tool 永远进过程。
 */
export function splitProcessRenderItems(items: RenderItem[]): ProcessSplit {
  if (items.length === 0) {
    return { processItems: [], finalItems: [], hasProcess: false, hasFinal: false }
  }

  let lastTextIdx = -1
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]
    if (item.type === 'single' && item.content.type === 'text') {
      lastTextIdx = i
      break
    }
    break
  }

  if (lastTextIdx < 0) {
    return {
      processItems: items,
      finalItems: [],
      hasProcess: items.length > 0,
      hasFinal: false,
    }
  }

  let textRunStart = lastTextIdx
  while (textRunStart > 0) {
    const prev = items[textRunStart - 1]
    if (prev.type === 'single' && prev.content.type === 'text') {
      textRunStart -= 1
      continue
    }
    break
  }

  const finalItems = items.slice(textRunStart)
  const processItems = items.slice(0, textRunStart)

  return {
    processItems,
    finalItems,
    hasProcess: processItems.length > 0,
    hasFinal: finalItems.length > 0,
  }
}

/** v2 没有 isStreaming 标志：助手消息 time.completed 缺失即仍在流式 */
export function messageStillStreamingProcess(message: SessionMessageInfo): boolean {
  if (message.type !== 'assistant') return false
  return message.time.completed == null
}

/** 是否有可收进过程块的内容（tool / reasoning 等，不含尾部最终 text） */
export function messageHasProcessContent(message: SessionMessageInfo): boolean {
  if (message.type !== 'assistant') return false
  if (messageStillStreamingProcess(message)) return true
  return getProcessSplit(message).hasProcess
}

/** 是否有应留在折叠块外的最终 text（仅消息已结束后才拆） */
export function messageHasFinalContent(message: SessionMessageInfo): boolean {
  if (message.type !== 'assistant') return false
  if (messageStillStreamingProcess(message)) return false
  return getProcessSplit(message).hasFinal
}

/**
 * 内容是否会被渲染。
 *
 * 规则取自官方 `renderable()`（packages/session-ui/src/timeline/projection.ts）：
 *   - text / reasoning：正文非空白才渲染
 *   - reasoning：思考过程显示设为「关闭」时不渲染
 *   - tool：始终渲染（解析中的 streaming 工具也要让用户看到正在做什么）
 *
 * 可见性只看内容本身、**不看是否在流式**：早期版本在流式期间保留空片段，
 * 结果每个工具前那段还没收到 delta 的空文本都成了分组边界，工具被拆成
 * 「读取了 1 个文件」×N；消息一结束空片段被丢弃，又合并成一行，界面就在
 * 两种形态之间跳。空片段渲染出来是零高度，保留它没有任何视觉收益。
 */
function isRenderableContent(content: AssistantContent, options: Required<ContentGroupingOptions>): boolean {
  if (content.type === 'tool') return true
  if (content.type === 'reasoning' && !options.reasoningVisible) return false
  return hasVisibleText(content)
}

/**
 * 把原生 content 数组整成渲染条目。
 *
 * 与官方 `groupContent()` 的对应关系：官方会把相邻的 tool 合成一个
 * group（`toolGroupType`），这里沿用本仓库既有的「连续 tool 合并成一组」
 * 规则，视觉与交互保持不变。
 */
/** 按消息快照缓存内容分组：长会话里每个 assistant 每帧重算一遍分组纯属浪费 */
const renderGroupCache = new WeakMap<
  AssistantMessage,
  {
    source: AssistantContent[]
    length: number
    completed: number | undefined
    reasoningVisible: boolean
    items: RenderItem[]
  }
>()

export function groupContentForRender(message: AssistantMessage, options?: ContentGroupingOptions): RenderItem[] {
  const resolved: Required<ContentGroupingOptions> = { reasoningVisible: options?.reasoningVisible ?? true }
  const cached = renderGroupCache.get(message)
  if (
    cached &&
    cached.source === message.content &&
    cached.length === message.content.length &&
    cached.completed === message.time.completed &&
    cached.reasoningVisible === resolved.reasoningVisible
  ) {
    return cached.items
  }
  const result: RenderItem[] = []
  let toolGroup: ToolEntry[] = []

  const flushToolGroup = () => {
    if (toolGroup.length === 0) return
    result.push({ type: 'tool-group', tools: toolGroup })
    toolGroup = []
  }

  for (const entry of contentEntries(message)) {
    if (!isRenderableContent(entry.content, resolved)) continue

    if (entry.content.type === 'tool') {
      // todowrite：官方整卡不渲染（session-ui/tool-renderer.tsx:1197）
      if (entry.content.name.toLowerCase() === 'todowrite') continue
      toolGroup.push(entry as ToolEntry)
      continue
    }

    flushToolGroup()
    result.push({ type: 'single', id: entry.id, content: entry.content })
  }

  flushToolGroup()
  renderGroupCache.set(message, {
    source: message.content,
    length: message.content.length,
    completed: message.time.completed,
    reasoningVisible: resolved.reasoningVisible,
    items: result,
  })
  return result
}

const processSplitCache = new WeakMap<RenderItem[], ProcessSplit>()

export function getProcessSplit(message: AssistantMessage, options?: ContentGroupingOptions): ProcessSplit {
  const items = groupContentForRender(message, options)
  const cached = processSplitCache.get(items)
  if (cached) return cached
  const split = splitProcessRenderItems(items)
  processSplitCache.set(items, split)
  return split
}
