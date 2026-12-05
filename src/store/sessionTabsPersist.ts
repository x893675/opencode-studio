// ============================================
// sessionTabsPersist — 标签集合持久化
//
// 只做「序列化 / 解析 + 校验」这一层纯逻辑；读写 localStorage 与
// 防抖由 sessionTabsStore 负责。布局里的 pane id 在恢复时会重新生成
// （见 paneLayoutStore.remapLayoutIds），避免与新一轮会话的 id 撞车。
// ============================================

import type { PaneLayoutState, PaneNode } from './paneLayoutStore'
import type { TabContext } from './sessionTabsStore'

export const SESSION_TABS_STORAGE_KEY = 'opencode-session-tabs'

const VERSION = 1
/** 上限：防止异常数据把标签栏撑爆 */
const MAX_TABS = 24
const MIN_RATIO = 0.15
const MAX_RATIO = 0.85

export interface PersistedSessionTab {
  layout: PaneLayoutState
  context: TabContext
}

export interface PersistedSessionTabs {
  tabs: PersistedSessionTab[]
  activeIndex: number
}

function parseNode(value: unknown): PaneNode | null {
  if (!value || typeof value !== 'object') return null
  const node = value as Record<string, unknown>

  if (node.type === 'leaf') {
    if (typeof node.id !== 'string') return null
    if (node.sessionId !== null && typeof node.sessionId !== 'string') return null
    return { type: 'leaf', id: node.id, sessionId: (node.sessionId as string | null) ?? null }
  }

  if (node.type === 'split') {
    if (typeof node.id !== 'string') return null
    if (node.direction !== 'horizontal' && node.direction !== 'vertical') return null
    const first = parseNode(node.first)
    const second = parseNode(node.second)
    if (!first || !second) return null
    const ratio =
      typeof node.ratio === 'number' && Number.isFinite(node.ratio)
        ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, node.ratio))
        : 0.5
    return { type: 'split', id: node.id, direction: node.direction, ratio, first, second }
  }

  return null
}

function parseContext(value: unknown): TabContext {
  if (!value || typeof value !== 'object') return { serverId: null }
  const context = value as Record<string, unknown>
  return {
    serverId: typeof context.serverId === 'string' ? context.serverId : null,
    directory: typeof context.directory === 'string' ? context.directory : undefined,
    projectId: typeof context.projectId === 'string' ? context.projectId : undefined,
  }
}

function parseLayout(value: unknown): PaneLayoutState | null {
  if (!value || typeof value !== 'object') return null
  const layout = value as Record<string, unknown>
  const root = parseNode(layout.root)
  if (!root) return null
  return {
    root,
    focusedPaneId: typeof layout.focusedPaneId === 'string' ? layout.focusedPaneId : null,
    fullscreenPaneId: typeof layout.fullscreenPaneId === 'string' ? layout.fullscreenPaneId : null,
  }
}

/** 解析持久化的标签集合；整体不可用时返回 null，单个标签损坏只丢这一项 */
export function parsePersistedSessionTabs(raw: string | null): PersistedSessionTabs | null {
  if (!raw) return null
  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return null
  }
  if (!payload || typeof payload !== 'object') return null

  const data = payload as Record<string, unknown>
  if (data.version !== VERSION) return null
  if (!Array.isArray(data.tabs)) return null

  const tabs: PersistedSessionTab[] = []
  for (const item of data.tabs.slice(0, MAX_TABS)) {
    if (!item || typeof item !== 'object') continue
    const tab = item as Record<string, unknown>
    const layout = parseLayout(tab.layout)
    if (!layout) continue
    tabs.push({ layout, context: parseContext(tab.context) })
  }
  if (tabs.length === 0) return null

  const rawIndex = typeof data.activeIndex === 'number' ? Math.trunc(data.activeIndex) : 0
  // -1 表示「首页」：标签还在，但没有活动标签（刷新后回到起始屏）
  const activeIndex = rawIndex < 0 ? -1 : Math.min(tabs.length - 1, rawIndex)
  return { tabs, activeIndex }
}

/** 序列化标签集合（activeIndex 已按当前活动标签归一；-1 = 首页 / 无活动标签） */
export function serializeSessionTabs(tabs: PersistedSessionTab[], activeIndex: number): string {
  return JSON.stringify({
    version: VERSION,
    activeIndex,
    tabs: tabs.slice(0, MAX_TABS).map(tab => ({
      layout: tab.layout,
      context: tab.context,
    })),
  })
}
