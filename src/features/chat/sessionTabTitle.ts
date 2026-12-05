import type { PaneLayoutState, PaneNode } from '../../store/paneLayoutStore'

export interface PaneEntry {
  paneId: string
  sessionId: string | null
}

/** 所有叶子 pane，按前序（左上优先）排列 */
export function paneEntries(node: PaneNode): PaneEntry[] {
  if (node.type === 'leaf') return [{ paneId: node.id, sessionId: node.sessionId }]
  return [...paneEntries(node.first), ...paneEntries(node.second)]
}

/** 带会话的叶子 pane：标签标题只展示这些，空 pane 不参与拼接 */
export function namedPaneEntries(node: PaneNode): Array<PaneEntry & { sessionId: string }> {
  return paneEntries(node).filter((entry): entry is PaneEntry & { sessionId: string } => !!entry.sessionId)
}

/** 前序（左上优先）找第一个带会话的叶子，用作标签标题来源 */
export function firstSessionKeyOf(node: PaneNode): string | null {
  if (node.type === 'leaf') return node.sessionId
  return firstSessionKeyOf(node.first) ?? firstSessionKeyOf(node.second)
}

/**
 * 标签的主会话：聚焦 pane 有会话就用它（与路由、Header 一致），
 * 否则退回第一个非空会话。
 */
export function primarySessionKeyOf(layout: PaneLayoutState): string | null {
  const entries = paneEntries(layout.root)
  const focused = layout.focusedPaneId ? entries.find(entry => entry.paneId === layout.focusedPaneId) : undefined
  if (focused?.sessionId) return focused.sessionId
  return firstSessionKeyOf(layout.root)
}

/** 标题优先级：messageStore 实时标题 → 交接缓存 → 兜底文案 */
export function resolveSessionTabTitle(input: {
  sessionKey: string | null
  liveTitle?: string | null
  cachedTitle?: string | null
  fallback: string
}): string {
  if (!input.sessionKey) return input.fallback
  const live = input.liveTitle?.trim()
  if (live) return live
  const cached = input.cachedTitle?.trim()
  if (cached) return cached
  return input.fallback
}

/** 拼给 aria-label：项目名 + 各 pane 标题（聚焦项的「当前」标记交给 tooltip 逐行标注） */
export function composeTabTitles(projectName: string | undefined, titles: string[]): string {
  const body = titles.join(' | ')
  return projectName ? `${projectName} · ${body}` : body
}

/** 固定宽度：单 pane 180，每多一个 pane 加 80，封顶 320 */
export function tabMaxWidth(paneCount: number): number {
  return Math.min(320, 180 + 80 * (Math.max(1, paneCount) - 1))
}
