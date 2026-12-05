// ============================================
// sessionTabsStore — 对话区标签（标签在外，pane 树在内）
//
// 设计：paneLayoutStore 始终只保存「当前活动标签」的一份布局；
// 每个标签在 sessionTabsStore 里保存自己的布局快照。切换标签 =
// 保存当前布局（写透镜像）→ 恢复目标布局。
// ============================================

import { useSyncExternalStore } from 'react'
import type { ToolId } from '../features/tools/toolIds'
import { paneLayoutStore, type PaneLayoutState, type PaneLeaf, type PaneNode } from './paneLayoutStore'
import { parsePersistedSessionTabs, serializeSessionTabs, SESSION_TABS_STORAGE_KEY } from './sessionTabsPersist'

export type TabLayout = PaneLayoutState

export interface TabContext {
  serverId: string | null
  directory?: string
  /**
   * 标签所属项目（服务端 projectID，单台 server 内唯一）。
   * 铁律：一个标签内的所有 pane 永远属于同一个项目，判定见 `isForeignTabContext`。
   */
  projectId?: string
}

export interface ChatTab {
  kind: 'chat'
  id: string
  layout: TabLayout
  context: TabContext
}

/**
 * 工具标签：独占整块对话区，不进 pane 树、不带项目上下文。
 * 名字保留 `SessionTab` 是为了少改调用方，语义上已经是「应用标签」。
 */
export interface ToolTab {
  kind: 'tool'
  id: string
  toolId: ToolId
}

export type SessionTab = ChatTab | ToolTab

export function isChatTab(tab: SessionTab | null | undefined): tab is ChatTab {
  return tab?.kind === 'chat'
}

export function isToolTab(tab: SessionTab | null | undefined): tab is ToolTab {
  return tab?.kind === 'tool'
}

export interface SessionTabsSnapshot {
  tabs: SessionTab[]
  activeTabId: string | null
}

export interface TabActivation {
  tabId: string
  sessionKey: string | null
  paneId: string | null
  context: TabContext
  /** 工具标签才有值；对话标签为 null */
  toolId: ToolId | null
}

/** localStorage 的最小适配面（测试可传 null 关闭持久化） */
export type SessionTabsStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface SessionTabsStoreOptions {
  storage?: SessionTabsStorage | null
}

/** 标签集合落盘防抖：布局拖动会高频 emit，不必每次都写 localStorage */
const SAVE_DEBOUNCE_MS = 300

function defaultTabsStorage(): SessionTabsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

let _nextTabId = 1

function genTabId(): string {
  return `tab-${_nextTabId++}`
}

function leavesOf(node: PaneNode): PaneLeaf[] {
  if (node.type === 'leaf') return [node]
  return [...leavesOf(node.first), ...leavesOf(node.second)]
}

/** 布局里所有带会话的 key（标签运行中圆点用） */
export function sessionKeysOfLayout(layout: TabLayout): string[] {
  return leavesOf(layout.root)
    .map(leaf => leaf.sessionId)
    .filter((key): key is string => Boolean(key))
}

function findLeaf(node: PaneNode, paneId: string): PaneLeaf | null {
  if (node.type === 'leaf') return node.id === paneId ? node : null
  return findLeaf(node.first, paneId) ?? findLeaf(node.second, paneId)
}

function firstSessionLeaf(node: PaneNode): PaneLeaf | null {
  if (node.type === 'leaf') return node.sessionId ? node : null
  return firstSessionLeaf(node.first) ?? firstSessionLeaf(node.second)
}

function isBlankLayout(layout: TabLayout): boolean {
  return layout.root.type === 'leaf' && layout.root.sessionId === null
}

/** 标签对应的 pane 布局：工具标签没有会话，统一给一份空布局，避免残留上一个标签的焦点会话 */
function layoutForTab(tab: SessionTab): TabLayout {
  return tab.kind === 'chat' ? tab.layout : paneLayoutStore.createPaneLayout(null)
}

/** 把布局里命中的会话清成空白 pane（返回原对象表示没变化） */
function clearSessionsFromLayout(layout: TabLayout, deleted: ReadonlySet<string>): TabLayout {
  let changed = false
  const walk = (node: PaneNode): PaneNode => {
    if (node.type === 'leaf') {
      if (!node.sessionId || !deleted.has(node.sessionId)) return node
      changed = true
      return { ...node, sessionId: null }
    }
    const first = walk(node.first)
    const second = walk(node.second)
    if (first === node.first && second === node.second) return node
    return { ...node, first, second }
  }
  const root = walk(layout.root)
  return changed ? { ...layout, root } : layout
}

function mergeContext(current: TabContext, next?: Partial<TabContext>): TabContext {
  if (!next) return current
  const merged: TabContext = {
    serverId: next.serverId ?? current.serverId,
    directory: next.directory ?? current.directory,
    projectId: next.projectId ?? current.projectId,
  }
  if (
    merged.serverId === current.serverId &&
    merged.directory === current.directory &&
    merged.projectId === current.projectId
  ) {
    return current
  }
  return merged
}

/** 标签里是否已经有会话（空标签可以被任意项目复用） */
export function tabHasSessions(layout: TabLayout): boolean {
  return sessionKeysOfLayout(layout).length > 0
}

/**
 * 标签铁律：一个标签内的所有 pane 永远属于同一个项目（同一台服务器）。
 *
 * 只有两边都已知时才判定；深链 / 索引尚未加载时保持旧的复用行为，
 * 避免把「还不知道项目」误判成跨项目。
 */
export function isForeignTabContext(current: TabContext, next?: Partial<TabContext>): boolean {
  if (!next) return false
  const nextServer = next.serverId ?? current.serverId
  if (current.serverId && nextServer && current.serverId !== nextServer) return true
  return !!current.projectId && !!next.projectId && current.projectId !== next.projectId
}

/**
 * 铁律核对：标签里是否混进了别的项目的会话。
 *
 * 入口守卫（openSession / openBlankTab / navigatePaneToSession / 跨项目拖拽）已经
 * 拦住所有已知路径，这个是给「将来新增的写入路径」留的核对网：开发环境里一旦
 * 命中就在控制台告警，配合测试防止铁律被慢慢侵蚀。
 *
 * 返回第一个冲突的会话 key；没有冲突（或项目未知）返回 null。
 */
export function findForeignSessionInTab(
  layout: TabLayout,
  projectId: string | undefined,
  resolveProject: (sessionKey: string) => string | undefined,
): string | null {
  if (!projectId) return null
  for (const sessionKey of sessionKeysOfLayout(layout)) {
    const sessionProjectId = resolveProject(sessionKey)
    if (sessionProjectId && sessionProjectId !== projectId) return sessionKey
  }
  return null
}

/**
 * 标签铁律（拖拽 entry）：把会话拖进标签内的 pane 之前判定它是否属于别的项目。
 *
 * 与 `isForeignTabContext` 的区别是这里有「标签里还没有会话就不算冲突」的前置：
 * 空标签可以归给任意项目。项目未知时返回 false，保持旧的复用行为。
 */
export function isForeignSessionForTab(
  tab: SessionTab | null | undefined,
  session: { serverId?: string; projectId?: string },
): boolean {
  if (!isChatTab(tab) || !tabHasSessions(tab.layout)) return false
  return isForeignTabContext(tab.context, session)
}

export class SessionTabsStore {
  private tabs: SessionTab[]
  private activeTabId: string | null
  private listeners = new Set<() => void>()
  private snapshot: SessionTabsSnapshot
  private readonly unsubscribePane: () => void
  private readonly storage: SessionTabsStorage | null
  private saveTimer: ReturnType<typeof setTimeout> | null = null

  constructor(options: SessionTabsStoreOptions = {}) {
    this.storage = options.storage === undefined ? defaultTabsStorage() : options.storage

    const restored = this.storage ? parsePersistedSessionTabs(this.storage.getItem(SESSION_TABS_STORAGE_KEY)) : null

    if (restored) {
      // 恢复时重排 pane id：页面的 id 计数器每次启动都从头开始
      const tabs: SessionTab[] = restored.tabs.map(item =>
        item.kind === 'tool'
          ? { kind: 'tool', id: genTabId(), toolId: item.toolId }
          : {
              kind: 'chat',
              id: genTabId(),
              layout: paneLayoutStore.remapLayoutIds(item.layout),
              context: item.context,
            },
      )
      // activeIndex = -1：上次停在起始屏，恢复后保持「标签还在、没有活动标签」
      const active = restored.activeIndex >= 0 ? (tabs[restored.activeIndex] ?? null) : null
      this.tabs = tabs
      this.activeTabId = active?.id ?? null
      paneLayoutStore.setLayout(active ? layoutForTab(active) : paneLayoutStore.createPaneLayout(null))
    } else {
      // 没有可恢复的标签：直接进起始屏。不自动造一个「不知道属于哪个项目」的空白对话，
      // 第一个标签由用户的新建动作（+ / 侧栏新建 / 打开会话）产生。
      this.tabs = []
      this.activeTabId = null
      paneLayoutStore.setLayout(paneLayoutStore.createPaneLayout(null))
    }

    this.snapshot = { tabs: this.tabs, activeTabId: this.activeTabId }
    // 订阅放在恢复之后：恢复时的 setLayout 不需要再镜像回标签
    this.unsubscribePane = paneLayoutStore.subscribe(() => this.syncActiveLayout())
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): SessionTabsSnapshot => this.snapshot

  dispose = (): void => {
    this.flushPersistence()
    this.unsubscribePane()
    this.listeners.clear()
  }

  /** 立即落盘（pagehide / 卸载前调用，避免丢掉最后一次改动） */
  flushPersistence(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    this.saveNow()
  }

  getActiveTab(): SessionTab | null {
    if (!this.activeTabId) return null
    return this.tabs.find(tab => tab.id === this.activeTabId) ?? null
  }

  /** 是否停在起始屏（没有活动标签，可能有也可能没有标签） */
  isHome(): boolean {
    return this.activeTabId === null
  }

  /**
   * 回到起始屏：保留已打开的标签，只退出当前活动标签。
   *
   * 用于 logo / 首页入口：不销毁用户的工作现场，点回任意标签即可恢复原来的布局。
   */
  goHome(): void {
    if (this.activeTabId === null) return
    // 先把活动标签的快照留住（布局本来就在同步），再摘掉活动标签
    this.activeTabId = null
    paneLayoutStore.setLayout(paneLayoutStore.createPaneLayout(null))
    this.emit()
  }

  findBySession(sessionKey: string): { tabId: string; paneId: string } | null {
    for (const tab of this.tabs) {
      if (!isChatTab(tab)) continue
      const leaf = leavesOf(tab.layout.root).find(item => item.sessionId === sessionKey)
      if (leaf) return { tabId: tab.id, paneId: leaf.id }
    }
    return null
  }

  /**
   * 打开会话：空白活动标签 → 复用；已开 → 激活所在标签并聚焦对应 pane；
   * 否则新建标签。返回激活信息供 App 写路由。
   */
  openSession(
    sessionKey: string,
    context?: Partial<TabContext>,
    options?: { replaceActivePane?: boolean },
  ): TabActivation {
    const existing = this.findBySession(sessionKey)
    if (existing) {
      if (existing.tabId !== this.activeTabId) {
        this.activateTab(existing.tabId)
      } else {
        paneLayoutStore.focusPane(existing.paneId)
      }
      const active = this.getActiveTab()
      if (isChatTab(active)) this.updateContext(active, context)
      return {
        tabId: this.activeTabId!,
        sessionKey,
        paneId: existing.paneId,
        context: (isChatTab(active) ? active.context : null) ?? { serverId: null },
        toolId: null,
      }
    }

    const active = this.getActiveTab()
    // 工具标签不承载会话：既不复用它的空白布局，也不把会话塞进它的位置
    const activeChat = isChatTab(active) ? active : null
    // 移动端没有标签栏：直接替换当前 pane 的会话，不堆隐藏标签
    if (options?.replaceActivePane && activeChat) {
      const paneId = activeChat.layout.focusedPaneId ?? activeChat.layout.root.id
      paneLayoutStore.setPaneSession(paneId, sessionKey)
      this.updateContext(activeChat, context)
      return { tabId: activeChat.id, sessionKey, paneId, context: activeChat.context, toolId: null }
    }

    if (activeChat) {
      const focusedLeaf = activeChat.layout.focusedPaneId
        ? findLeaf(activeChat.layout.root, activeChat.layout.focusedPaneId)
        : null
      // 空白标签，或标签内刚 split 出来的空白 pane：直接落进去，不新建标签。
      // 铁律：已承载会话的标签不能被另一个项目/服务器的会话复用，否则必须开新标签。
      const blankPane = isBlankLayout(activeChat.layout)
        ? (activeChat.layout.root as PaneLeaf)
        : focusedLeaf && focusedLeaf.sessionId === null
          ? focusedLeaf
          : null
      const foreign = isForeignSessionForTab(activeChat, {
        serverId: context?.serverId ?? undefined,
        projectId: context?.projectId,
      })
      if (blankPane && !foreign) {
        paneLayoutStore.setPaneSession(blankPane.id, sessionKey)
        this.updateContext(activeChat, context)
        return { tabId: activeChat.id, sessionKey, paneId: blankPane.id, context: activeChat.context, toolId: null }
      }
    }

    const layout = paneLayoutStore.createPaneLayout(sessionKey)
    const tab: ChatTab = {
      kind: 'chat',
      id: genTabId(),
      layout,
      context: mergeContext(activeChat?.context ?? { serverId: null }, context),
    }
    this.tabs = [...this.tabs, tab]
    this.activeTabId = tab.id
    paneLayoutStore.setLayout(layout)
    this.emit()
    return { tabId: tab.id, sessionKey, paneId: layout.focusedPaneId, context: tab.context, toolId: null }
  }

  /** 新建空白标签（活动标签已聚焦空白 pane 时直接复用） */
  openBlankTab(context?: Partial<TabContext>, options?: { replaceActiveTab?: boolean }): TabActivation {
    const active = this.getActiveTab()
    const activeChat = isChatTab(active) ? active : null
    // 移动端没有标签栏：把当前标签重置成一个空白对话，而不是堆隐藏标签
    if (options?.replaceActiveTab && active) {
      const layout = paneLayoutStore.createPaneLayout(null)
      const tab: ChatTab = {
        kind: 'chat',
        id: active.id,
        layout,
        context: mergeContext(activeChat?.context ?? { serverId: null }, context),
      }
      this.tabs = this.tabs.map(item => (item.id === active.id ? tab : item))
      this.activeTabId = tab.id
      paneLayoutStore.setLayout(layout)
      this.emit()
      return this.activationForTab(tab)
    }

    if (activeChat) {
      const focusedLeaf = activeChat.layout.focusedPaneId
        ? findLeaf(activeChat.layout.root, activeChat.layout.focusedPaneId)
        : null
      // 铁律：已承载会话的标签不能把空白 pane 借给另一个项目的「新对话」
      const foreign = isForeignSessionForTab(activeChat, {
        serverId: context?.serverId ?? undefined,
        projectId: context?.projectId,
      })
      if (isBlankLayout(activeChat.layout) || (focusedLeaf?.sessionId === null && !foreign)) {
        this.updateContext(activeChat, context)
        return this.activationForTab(activeChat)
      }
    }

    const layout = paneLayoutStore.createPaneLayout(null)
    const tab: ChatTab = {
      kind: 'chat',
      id: genTabId(),
      layout,
      context: mergeContext(activeChat?.context ?? { serverId: null }, context),
    }
    this.tabs = [...this.tabs, tab]
    this.activeTabId = tab.id
    paneLayoutStore.setLayout(layout)
    this.emit()
    return this.activationForTab(tab)
  }

  /**
   * 打开工具标签：同一工具只保留一个标签，已存在则激活。
   *
   * 工具标签不承载会话，也不会去复用空白对话标签——那会把「属于某项目的空对话」
   * 变成没有项目归属的工具页，破坏标签铁律。
   *
   * 也不替换当前对话标签（移动端同样如此）：工具页关闭后要能回到原来的对话，
   * 直接把对话标签改成工具页会让用户的标签与布局凭空消失。
   */
  openToolTab(toolId: ToolId): TabActivation {
    const existing = this.tabs.find(tab => isToolTab(tab) && tab.toolId === toolId)
    if (existing) {
      return this.activateTab(existing.id) ?? this.activationForTab(existing)
    }

    const tab: ToolTab = { kind: 'tool', id: genTabId(), toolId }
    this.tabs = [...this.tabs, tab]
    this.activeTabId = tab.id
    paneLayoutStore.setLayout(paneLayoutStore.createPaneLayout(null))
    this.emit()
    return this.activationForTab(tab)
  }

  /** 激活标签：恢复该标签的布局与焦点，返回路由所需信息 */
  activateTab(tabId: string): TabActivation | null {
    const tab = this.tabs.find(item => item.id === tabId)
    if (!tab) return null

    this.activeTabId = tab.id
    paneLayoutStore.setLayout(layoutForTab(tab))
    this.emit()
    return this.activationForTab(tab)
  }

  /** 按偏移量切换标签（Ctrl+PageUp/Down），循环；起始屏上第一次按下进入相邻标签 */
  activateTabByOffset(offset: number): TabActivation | null {
    if (this.tabs.length === 0) return null
    const index = this.tabs.findIndex(tab => tab.id === this.activeTabId)
    if (index === -1) {
      const next = offset < 0 ? this.tabs[this.tabs.length - 1] : this.tabs[0]
      return this.activateTab(next.id)
    }
    if (this.tabs.length < 2) return null
    const next = this.tabs[(index + offset + this.tabs.length) % this.tabs.length]
    return this.activateTab(next.id)
  }

  /** 关闭标签：激活左邻，其次右邻；关掉最后一个时回到起始屏（不留空白标签） */
  closeTab(tabId: string): TabActivation | null {
    const index = this.tabs.findIndex(tab => tab.id === tabId)
    if (index === -1) return null

    if (this.tabs.length === 1) {
      this.tabs = []
      this.activeTabId = null
      paneLayoutStore.setLayout(paneLayoutStore.createPaneLayout(null))
      this.emit()
      return null
    }

    const wasActive = this.activeTabId === tabId
    const remaining = this.tabs.filter(tab => tab.id !== tabId)
    let nextActive = this.activeTabId
    if (wasActive) {
      const neighbour = remaining[Math.max(0, index - 1)] ?? remaining[0]
      nextActive = neighbour.id
    }
    this.tabs = remaining
    this.activeTabId = nextActive

    if (!wasActive) {
      this.emit()
      return null
    }

    const nextTab = this.tabs.find(tab => tab.id === nextActive)!
    paneLayoutStore.setLayout(layoutForTab(nextTab))
    this.emit()
    return this.activationForTab(nextTab)
  }

  /** 关闭除指定标签外的所有标签（右键「关闭其他」）；保留的标签成为活动标签 */
  closeOtherTabs(tabId: string): TabActivation | null {
    const kept = this.tabs.find(tab => tab.id === tabId)
    if (!kept) return null
    if (this.tabs.length === 1) return null

    this.tabs = [kept]
    this.activeTabId = tabId
    paneLayoutStore.setLayout(layoutForTab(kept))
    this.emit()
    return this.activationForTab(kept)
  }

  /** 关闭指定标签右侧的所有标签（右键「关闭右侧」）；活动标签被关掉时激活该标签 */
  closeTabsToRight(tabId: string): TabActivation | null {
    const index = this.tabs.findIndex(tab => tab.id === tabId)
    if (index === -1 || index === this.tabs.length - 1) return null

    const remaining = this.tabs.slice(0, index + 1)
    const activeSurvives = remaining.some(tab => tab.id === this.activeTabId)
    this.tabs = remaining
    if (activeSurvives) {
      this.emit()
      return null
    }

    const next = remaining[index]
    this.activeTabId = next.id
    paneLayoutStore.setLayout(layoutForTab(next))
    this.emit()
    return this.activationForTab(next)
  }

  /**
   * 会话被删除（服务端事件）：
   * - 所有标签（含非活动标签的快照）里清掉这些会话；
   * - 因为这次删除而变空的标签自动关闭（只剩一个时保留，作为空白标签）。
   */
  handleSessionsDeleted(sessionKeys: string[]): void {
    const deleted = new Set(sessionKeys)
    if (deleted.size === 0) return

    const activeIndex = this.tabs.findIndex(tab => tab.id === this.activeTabId)
    const emptied = new Set<string>()
    let changed = false
    const cleared: SessionTab[] = this.tabs.map(tab => {
      // 工具标签没有会话，删除事件与它无关
      if (!isChatTab(tab)) return tab
      // 活动标签可能已经被 paneLayoutStore.clearSession 清过：用「删前是否包含这些会话」判断，
      // 否则清空后 layout 没变，会被误判成「本次没有变空」而留下空白标签
      const touched = sessionKeysOfLayout(tab.layout).some(key => deleted.has(key))
      if (!touched) return tab
      const layout = clearSessionsFromLayout(tab.layout, deleted)
      changed = true
      if (isBlankLayout(layout)) emptied.add(tab.id)
      return layout === tab.layout ? tab : { ...tab, layout }
    })
    if (!changed) return

    let survivors = cleared.filter(tab => !emptied.has(tab.id))
    // 全被删空时保留活动标签，避免标签栏整个消失
    if (survivors.length === 0) {
      const fallback = cleared.find(tab => tab.id === this.activeTabId) ?? cleared[0]
      survivors = [fallback]
    }

    let nextActiveId = this.activeTabId
    if (!survivors.some(tab => tab.id === nextActiveId)) {
      nextActiveId = null
      // 从原位置向左右找最近的存活标签
      for (let offset = 1; offset <= this.tabs.length && !nextActiveId; offset++) {
        const candidates = [this.tabs[activeIndex - offset], this.tabs[activeIndex + offset]]
        for (const candidate of candidates) {
          if (candidate && survivors.some(tab => tab.id === candidate.id)) {
            nextActiveId = candidate.id
            break
          }
        }
      }
      nextActiveId = nextActiveId ?? survivors[0].id
    }

    this.tabs = survivors
    this.activeTabId = nextActiveId
    paneLayoutStore.setLayout(layoutForTab(survivors.find(tab => tab.id === nextActiveId)!))
    this.emit()
  }

  /** 拖拽排序：把 from 插到 to 之前 */
  moveTab(fromTabId: string, toTabId: string): void {
    if (fromTabId === toTabId) return
    const fromIndex = this.tabs.findIndex(tab => tab.id === fromTabId)
    const toIndex = this.tabs.findIndex(tab => tab.id === toTabId)
    if (fromIndex === -1 || toIndex === -1) return

    const next = [...this.tabs]
    const [moved] = next.splice(fromIndex, 1)
    const insertAt = next.findIndex(tab => tab.id === toTabId)
    next.splice(insertAt === -1 ? toIndex : insertAt, 0, moved)
    this.tabs = next
    this.emit()
  }

  setActiveContext(context: Partial<TabContext>): void {
    const active = this.getActiveTab()
    if (!isChatTab(active)) return
    this.updateContext(active, context)
  }

  /** 更新指定标签的上下文（持久化迁移补 projectId 用） */
  setTabContext(tabId: string, context: Partial<TabContext>): void {
    const tab = this.tabs.find(item => item.id === tabId)
    if (!isChatTab(tab)) return
    this.updateContext(tab, context)
  }

  private updateContext(tab: ChatTab, context?: Partial<TabContext>): void {
    if (!context) return
    // 必须用「当前」的标签对象：调用方（openSession 等）手里的 tab 可能刚被
    // setPaneSession 触发的布局同步替换过，用旧对象会把它写回覆盖掉布局。
    const found = this.tabs.find(item => item.id === tab.id)
    const current = isChatTab(found) ? found : tab
    const merged = mergeContext(current.context, context)
    if (merged === current.context) return
    this.replaceTab({ ...current, context: merged })
  }

  private replaceTab(next: SessionTab): void {
    this.tabs = this.tabs.map(tab => (tab.id === next.id ? next : tab))
    this.emit()
  }

  /** paneLayoutStore 变更 → 镜像到活动标签 */
  private syncActiveLayout(): void {
    const active = this.getActiveTab()
    // 工具标签没有布局，不能把当前的空白布局镜像进去
    if (!isChatTab(active)) return
    const layout = paneLayoutStore.getLayout()
    if (
      active.layout.root === layout.root &&
      active.layout.focusedPaneId === layout.focusedPaneId &&
      active.layout.fullscreenPaneId === layout.fullscreenPaneId
    ) {
      return
    }
    this.replaceTab({ ...active, layout })
  }

  private activationForTab(tab: SessionTab): TabActivation {
    if (tab.kind === 'tool') {
      return { tabId: tab.id, sessionKey: null, paneId: null, toolId: tab.toolId, context: { serverId: null } }
    }
    const focusedLeaf = tab.layout.focusedPaneId ? findLeaf(tab.layout.root, tab.layout.focusedPaneId) : null
    const leaf = focusedLeaf ?? firstSessionLeaf(tab.layout.root) ?? leavesOf(tab.layout.root)[0] ?? null
    return {
      tabId: tab.id,
      sessionKey: leaf?.sessionId ?? null,
      paneId: leaf?.id ?? null,
      context: tab.context,
      toolId: null,
    }
  }

  private emit(): void {
    this.snapshot = { tabs: this.tabs, activeTabId: this.activeTabId }
    this.scheduleSave()
    for (const listener of this.listeners) listener()
  }

  private scheduleSave(): void {
    if (!this.storage || this.saveTimer !== null) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      this.saveNow()
    }, SAVE_DEBOUNCE_MS)
  }

  private saveNow(): void {
    if (!this.storage) return
    // -1：停在起始屏（标签还在，但没有活动标签）
    const activeIndex = this.activeTabId ? this.tabs.findIndex(tab => tab.id === this.activeTabId) : -1
    try {
      this.storage.setItem(SESSION_TABS_STORAGE_KEY, serializeSessionTabs(this.tabs, activeIndex))
    } catch {
      // 存储不可用（隐私模式 / 配额满）时静默降级：标签功能本身不依赖持久化
    }
  }
}

export const sessionTabsStore = new SessionTabsStore()

if (typeof window !== 'undefined') {
  // 刷新/关闭页面时防抖还没到点：补一次同步写入
  window.addEventListener('pagehide', () => sessionTabsStore.flushPersistence())
}

export function useSessionTabs(): SessionTabsSnapshot {
  return useSyncExternalStore(sessionTabsStore.subscribe, sessionTabsStore.getSnapshot)
}
