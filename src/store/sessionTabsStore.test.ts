import { beforeEach, describe, expect, it, vi } from 'vitest'
import { paneLayoutStore } from './paneLayoutStore'
import {
  findForeignSessionInTab,
  isForeignSessionForTab,
  sessionKeysOfLayout,
  SessionTabsStore,
  type ChatTab,
  type SessionTab,
} from './sessionTabsStore'
import { parsePersistedSessionTabs, serializeSessionTabs, SESSION_TABS_STORAGE_KEY } from './sessionTabsPersist'

function chatTabOf(tab: SessionTab | null | undefined): ChatTab {
  if (!tab || tab.kind !== 'chat') throw new Error('expected a chat tab')
  return tab
}

describe('sessionTabsStore', () => {
  let store: SessionTabsStore

  beforeEach(() => {
    paneLayoutStore.reset()
    store = new SessionTabsStore({ storage: null })
  })

  it('starts on the start screen without creating a blank tab', () => {
    const snapshot = store.getSnapshot()
    expect(snapshot.tabs).toHaveLength(0)
    expect(snapshot.activeTabId).toBeNull()
    expect(store.getActiveTab()).toBeNull()
    expect(store.isHome()).toBe(true)
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()
  })

  it('creates the first tab when opening a session from the start screen', () => {
    const activation = store.openSession('local::a')

    const snapshot = store.getSnapshot()
    expect(snapshot.tabs).toHaveLength(1)
    expect(snapshot.activeTabId).toBe(snapshot.tabs[0].id)
    expect(store.isHome()).toBe(false)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::a')
    expect(activation.sessionKey).toBe('local::a')
    expect(activation.paneId).toBe(paneLayoutStore.getFocusedPaneId())
  })

  it('reuses the active blank tab when opening a session', () => {
    store.openBlankTab()
    const activation = store.openSession('local::a')

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::a')
    expect(activation.sessionKey).toBe('local::a')
    expect(activation.paneId).toBe(paneLayoutStore.getFocusedPaneId())
  })

  it('creates a new tab when the active tab already has a session', () => {
    store.openSession('local::a')
    store.openSession('local::b')

    const snapshot = store.getSnapshot()
    expect(snapshot.tabs).toHaveLength(2)
    expect(snapshot.activeTabId).toBe(snapshot.tabs[1].id)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::b')
  })

  it('activates the existing tab instead of creating a duplicate', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId
    store.openSession('local::b')

    const activation = store.openSession('local::a')

    expect(store.getSnapshot().tabs).toHaveLength(2)
    expect(store.getSnapshot().activeTabId).toBe(tabA)
    expect(activation.tabId).toBe(tabA)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::a')
  })

  it('restores the saved split layout when switching back to a tab', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    const paneA = paneLayoutStore.getFocusedPaneId()!
    paneLayoutStore.splitPane(paneA, 'horizontal', 'local::a-2')

    store.openSession('local::b')
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(1)

    store.activateTab(tabA)
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(2)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::a-2')
  })

  it('mirrors pane layout mutations into the active tab', () => {
    store.openSession('local::a')
    const tabId = store.getSnapshot().activeTabId!

    paneLayoutStore.setFocusedSession('local::a-renamed')

    const tab = chatTabOf(store.getSnapshot().tabs.find(item => item.id === tabId))
    expect(tab.layout.root).toMatchObject({ sessionId: 'local::a-renamed' })
  })

  it('closes the active tab and activates its left neighbour', () => {
    store.openSession('local::a')
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!
    store.openSession('local::c')
    const tabC = store.getSnapshot().activeTabId!

    const activation = store.closeTab(tabC)

    expect(store.getSnapshot().tabs).toHaveLength(2)
    expect(store.getSnapshot().activeTabId).toBe(tabB)
    expect(activation?.sessionKey).toBe('local::b')
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::b')
  })

  it('falls back to the right neighbour when closing the leftmost active tab', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!
    store.activateTab(tabA)

    const activation = store.closeTab(tabA)

    expect(store.getSnapshot().activeTabId).toBe(tabB)
    expect(activation?.sessionKey).toBe('local::b')
  })

  it('falls back to the start screen when closing the last tab', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!

    const activation = store.closeTab(tabA)

    const snapshot = store.getSnapshot()
    expect(activation).toBeNull()
    expect(snapshot.tabs).toHaveLength(0)
    expect(snapshot.activeTabId).toBeNull()
    expect(store.isHome()).toBe(true)
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(1)
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()
  })

  it('goHome keeps every tab but leaves no active one', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')
    expect(store.getSnapshot().tabs).toHaveLength(2)

    store.goHome()

    const snapshot = store.getSnapshot()
    expect(snapshot.tabs).toHaveLength(2)
    expect(snapshot.activeTabId).toBeNull()
    expect(store.isHome()).toBe(true)
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()

    // 点回标签恢复原来的会话与布局
    const activation = store.activateTab(tabA)
    expect(activation?.sessionKey).toBe('local::a')
    expect(store.getSnapshot().tabs).toHaveLength(2)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::a')
  })

  it('tab cycling from the start screen enters the first / last tab', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!

    store.goHome()
    expect(store.activateTabByOffset(1)?.tabId).toBe(tabA)

    store.goHome()
    expect(store.activateTabByOffset(-1)?.tabId).toBe(tabB)
  })

  it('does nothing when there are no tabs at all', () => {
    expect(store.activateTabByOffset(1)).toBeNull()
    expect(store.activateTabByOffset(-1)).toBeNull()
  })

  it('closes other tabs and activates the kept one', () => {
    store.openSession('local::a')
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!
    store.openSession('local::c')

    const activation = store.closeOtherTabs(tabB)

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toEqual([tabB])
    expect(store.getSnapshot().activeTabId).toBe(tabB)
    expect(activation?.sessionKey).toBe('local::b')
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::b')
  })

  it('closes tabs to the right of the given tab', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')
    store.openSession('local::c')
    expect(store.getSnapshot().activeTabId).not.toBe(tabA)

    const activation = store.closeTabsToRight(tabA)

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toEqual([tabA])
    expect(store.getSnapshot().activeTabId).toBe(tabA)
    expect(activation?.sessionKey).toBe('local::a')
  })

  it('keeps the active tab when it sits left of the closed range', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!
    store.openSession('local::c')
    store.activateTab(tabB)

    const activation = store.closeTabsToRight(tabB)

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toEqual([tabA, tabB])
    expect(store.getSnapshot().activeTabId).toBe(tabB)
    expect(activation).toBeNull()
  })

  it('closes the active tab when the deleted session was the only one it had', () => {
    store.openSession('local::a')
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!

    // useGlobalEvents 的实际顺序：先让标签 store 按原始布局判断，再清理实时布局
    store.handleSessionsDeleted(['local::b'])
    paneLayoutStore.clearSession('local::b')

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(store.getSnapshot().activeTabId).not.toBe(tabB)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::a')
  })

  it('closes tabs that become blank after their session is deleted', () => {
    store.openSession('local::a')
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!

    store.handleSessionsDeleted(['local::a'])

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toEqual([tabB])
    expect(store.getSnapshot().activeTabId).toBe(tabB)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::b')
    expect(store.findBySession('local::a')).toBeNull()
    expect(store.findBySession('local::b')).not.toBeNull()
  })

  it('keeps a single blank tab when the only session is deleted', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!

    store.handleSessionsDeleted(['local::a'])

    const snapshot = store.getSnapshot()
    expect(snapshot.tabs).toHaveLength(1)
    expect(snapshot.activeTabId).toBe(tabA)
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()
  })

  it('activates the left neighbour when the active tab empties out', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')

    store.handleSessionsDeleted(['local::b'])

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toEqual([tabA])
    expect(store.getSnapshot().activeTabId).toBe(tabA)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::a')
  })

  it('keeps a split tab alive and only clears the deleted pane', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    const paneA = paneLayoutStore.getFocusedPaneId()!
    paneLayoutStore.splitPane(paneA, 'horizontal', 'local::a-2')
    store.openSession('local::b')

    store.handleSessionsDeleted(['local::a-2'])

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toContain(tabA)
    store.activateTab(tabA)
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(2)
    expect(sessionKeysOfLayout(chatTabOf(store.getActiveTab()).layout)).toEqual(['local::a'])
    // 被清空的那个 pane 仍然存在，只是回到空白状态
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()
  })

  it('ignores deletions for unknown sessions', () => {
    store.openSession('local::a')
    const before = store.getSnapshot()

    store.handleSessionsDeleted(['local::nope'])

    expect(store.getSnapshot()).toBe(before)
  })

  it('cycles through tabs by offset (keyboard tab switching)', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')
    const tabB = store.getSnapshot().activeTabId!
    store.openSession('local::c')
    const tabC = store.getSnapshot().activeTabId!

    expect(store.activateTabByOffset(-1)?.tabId).toBe(tabB)
    expect(store.activateTabByOffset(1)?.tabId).toBe(tabC)
    // 右侧到头回到第一个
    expect(store.activateTabByOffset(1)?.tabId).toBe(tabA)
    // 左侧到头回到最后一个
    expect(store.activateTabByOffset(-1)?.tabId).toBe(tabC)
  })

  it('does nothing when only one tab exists', () => {
    store.openSession('local::a')

    expect(store.activateTabByOffset(1)).toBeNull()
  })

  it('moves a tab before another tab', () => {
    store.openSession('local::a')
    store.openSession('local::b')
    store.openSession('local::c')
    const [tabA, tabB, tabC] = store.getSnapshot().tabs.map(tab => tab.id)

    store.moveTab(tabC, tabA)

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toEqual([tabC, tabA, tabB])
  })

  it('does not create an extra tab when the active tab is already blank', () => {
    store.openBlankTab()
    store.openBlankTab()

    expect(store.getSnapshot().tabs).toHaveLength(1)
  })

  it('reuses the focused blank pane of a split tab instead of opening a new tab', () => {
    store.openSession('local::a')
    const paneA = paneLayoutStore.getFocusedPaneId()!
    paneLayoutStore.splitPane(paneA, 'horizontal', null)

    store.openBlankTab()

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(2)
  })

  it('opens a new blank tab when the active tab has a session', () => {
    store.openSession('local::a')
    const activation = store.openBlankTab({ serverId: 'local', directory: '/repo' })

    expect(store.getSnapshot().tabs).toHaveLength(2)
    expect(activation.sessionKey).toBeNull()
    expect(activation.context).toEqual({ serverId: 'local', directory: '/repo' })
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()
  })

  it('attaches a session created in a split blank pane without creating a tab', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    const paneA = paneLayoutStore.getFocusedPaneId()!
    paneLayoutStore.splitPane(paneA, 'horizontal', null)
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()

    store.openSession('local::new')

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(store.getSnapshot().activeTabId).toBe(tabA)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::new')
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(2)
  })

  it('replaces the focused pane instead of creating a tab (mobile)', () => {
    store.openSession('local::a')

    store.openSession('local::b', { serverId: 'local' }, { replaceActivePane: true })

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::b')
  })

  // ===== 标签铁律：一个标签内的 pane 永远属于同一个项目 =====

  it('同项目的会话复用拆出来的空白 pane', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })
    const tabA = store.getSnapshot().activeTabId!
    const paneA = paneLayoutStore.getFocusedPaneId()!
    paneLayoutStore.splitPane(paneA, 'horizontal', null)

    store.openSession('local::b', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(store.getSnapshot().activeTabId).toBe(tabA)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::b')
  })

  it('跨项目的会话不会落进已有标签，而是开新标签', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })
    const tabA = store.getSnapshot().activeTabId!
    const paneA = paneLayoutStore.getFocusedPaneId()!
    paneLayoutStore.splitPane(paneA, 'horizontal', null)

    const activation = store.openSession('local::b', {
      serverId: 'local',
      directory: '/repo-b',
      projectId: 'proj-b',
    })

    expect(store.getSnapshot().tabs).toHaveLength(2)
    expect(activation.tabId).not.toBe(tabA)
    expect(activation.context.projectId).toBe('proj-b')
    expect(store.findBySession('local::a')).toMatchObject({ tabId: tabA })
  })

  it('跨服务器的会话同样视为跨项目', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })
    paneLayoutStore.splitPane(paneLayoutStore.getFocusedPaneId()!, 'horizontal', null)

    store.openSession('remote::b', { serverId: 'remote', directory: '/repo-a', projectId: 'proj-a' })

    expect(store.getSnapshot().tabs).toHaveLength(2)
  })

  it('空白标签可以被任意项目复用，并更新项目上下文', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-b', projectId: 'proj-b' })

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(chatTabOf(store.getActiveTab()).context).toMatchObject({ projectId: 'proj-b' })
  })

  it('跨项目新建对话不会借用别人的空白 pane', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })
    paneLayoutStore.splitPane(paneLayoutStore.getFocusedPaneId()!, 'horizontal', null)

    const activation = store.openBlankTab({ serverId: 'local', directory: '/repo-b', projectId: 'proj-b' })

    expect(store.getSnapshot().tabs).toHaveLength(2)
    expect(activation.context.projectId).toBe('proj-b')
  })

  it('项目未知时保持旧的复用行为（深链 / 索引未加载）', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a' })
    paneLayoutStore.splitPane(paneLayoutStore.getFocusedPaneId()!, 'horizontal', null)

    store.openSession('local::b', { serverId: 'local', directory: '/repo-b' })

    expect(store.getSnapshot().tabs).toHaveLength(1)
  })

  it('复用空白 pane 时不会被上下文更新回滚掉布局（竞态回归）', () => {
    const activation = store.openSession('local::a', {
      serverId: 'local',
      directory: '/repo-a',
      projectId: 'proj-a',
    })

    const tab = chatTabOf(store.getSnapshot().tabs.find(item => item.id === activation.tabId))
    expect(sessionKeysOfLayout(tab.layout)).toEqual(['local::a'])
    expect(tab.context).toMatchObject({ directory: '/repo-a', projectId: 'proj-a' })
  })

  // ===== 拖拽入口的铁律判定 =====

  it('拖拽判定：空标签不算冲突（可以归给任意项目）', () => {
    const tab = store.getActiveTab()!
    expect(isForeignSessionForTab(tab, { serverId: 'local', projectId: 'proj-b' })).toBe(false)
  })

  it('拖拽判定：已有会话的标签拒绝别的项目 / 服务器', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })
    const tab = store.getActiveTab()!

    expect(isForeignSessionForTab(tab, { serverId: 'local', projectId: 'proj-a' })).toBe(false)
    expect(isForeignSessionForTab(tab, { serverId: 'local', projectId: 'proj-b' })).toBe(true)
    expect(isForeignSessionForTab(tab, { serverId: 'remote', projectId: 'proj-a' })).toBe(true)
    // 项目未知（索引 / 列表旧数据）保持旧行为，不误判
    expect(isForeignSessionForTab(tab, { serverId: 'local' })).toBe(false)
  })

  it('拖拽判定：没有活动标签时不算冲突', () => {
    expect(isForeignSessionForTab(null, { serverId: 'local', projectId: 'proj-b' })).toBe(false)
  })

  // ===== 核对网：给将来新增的写入路径兜底 =====
  it('核对网：同项目会话不报冲突', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })
    const tab = chatTabOf(store.getActiveTab())
    paneLayoutStore.splitPane(paneLayoutStore.getFocusedPaneId()!, 'horizontal', 'local::b')

    expect(findForeignSessionInTab(tab.layout, 'proj-a', () => 'proj-a')).toBeNull()
  })

  it('核对网：混进别的项目会话时返回该会话 key', () => {
    store.openSession('local::a', { serverId: 'local', directory: '/repo-a', projectId: 'proj-a' })
    const tab = chatTabOf(store.getActiveTab())

    const resolve = (sessionKey: string) => (sessionKey === 'local::a' ? 'proj-b' : undefined)
    expect(findForeignSessionInTab(tab.layout, 'proj-a', resolve)).toBe('local::a')
  })

  it('核对网：标签项目未知或会话项目未知时不误报', () => {
    store.openSession('local::a', { serverId: 'local' })
    const tab = chatTabOf(store.getActiveTab())

    expect(findForeignSessionInTab(tab.layout, undefined, () => 'proj-b')).toBeNull()
    expect(findForeignSessionInTab(tab.layout, 'proj-a', () => undefined)).toBeNull()
  })

  it('replaces the active tab with a blank one (mobile)', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!

    store.openBlankTab({ serverId: 'local', directory: '/repo' }, { replaceActiveTab: true })

    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(store.getSnapshot().activeTabId).toBe(tabA)
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()
  })

  it('finds a session across tabs', () => {
    store.openSession('local::a')
    const tabA = store.getSnapshot().activeTabId!
    store.openSession('local::b')

    expect(store.findBySession('local::a')).toMatchObject({ tabId: tabA })
    expect(store.findBySession('local::zzz')).toBeNull()
  })

  it('updates the active tab context', () => {
    store.openSession('local::a')
    store.setActiveContext({ serverId: 'local', directory: '/repo' })

    expect(chatTabOf(store.getActiveTab()).context).toEqual({ serverId: 'local', directory: '/repo' })
  })
})

describe('sessionTabsStore persistence', () => {
  function createMemoryStorage(seed?: string) {
    const map = new Map<string, string>()
    if (seed) map.set(SESSION_TABS_STORAGE_KEY, seed)
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value)
      },
    }
  }

  const persistedTabs = () =>
    serializeSessionTabs(
      [
        {
          kind: 'chat',
          layout: {
            root: { type: 'leaf', id: 'pane-old-1', sessionId: 'local::a' },
            focusedPaneId: 'pane-old-1',
            fullscreenPaneId: null,
          },
          context: { serverId: 'local', directory: '/repo' },
        },
        {
          kind: 'chat',
          layout: {
            root: { type: 'leaf', id: 'pane-old-2', sessionId: 'local::b' },
            focusedPaneId: 'pane-old-2',
            fullscreenPaneId: null,
          },
          context: { serverId: 'local', directory: '/repo' },
        },
      ],
      1,
    )

  beforeEach(() => {
    paneLayoutStore.reset()
  })

  it('restores the tab set and activates the persisted tab', () => {
    const storage = createMemoryStorage(persistedTabs())

    const restored = new SessionTabsStore({ storage })

    const snapshot = restored.getSnapshot()
    expect(snapshot.tabs).toHaveLength(2)
    expect(snapshot.activeTabId).toBe(snapshot.tabs[1].id)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('local::b')
    // 恢复时 id 已重排，不会沿用持久化里的旧 pane id
    expect(chatTabOf(snapshot.tabs[0]).layout.root).toMatchObject({ sessionId: 'local::a' })
    expect(chatTabOf(snapshot.tabs[0]).layout.root.id).not.toBe('pane-old-1')
    expect(chatTabOf(snapshot.tabs[0]).context).toEqual({ serverId: 'local', directory: '/repo' })

    restored.dispose()
  })

  it('restores the persisted tab projectId', () => {
    const raw = serializeSessionTabs(
      [
        {
          kind: 'chat',
          layout: {
            root: { type: 'leaf', id: 'pane-old-1', sessionId: 'local::a' },
            focusedPaneId: 'pane-old-1',
            fullscreenPaneId: null,
          },
          context: { serverId: 'local', directory: '/repo', projectId: 'proj-a' },
        },
      ],
      0,
    )
    const restored = new SessionTabsStore({ storage: createMemoryStorage(raw) })

    expect(chatTabOf(restored.getActiveTab()).context.projectId).toBe('proj-a')

    restored.dispose()
  })

  it('falls back to the start screen when the payload is unusable', () => {
    const storage = createMemoryStorage('{"version":1,"tabs":[]}')
    const restored = new SessionTabsStore({ storage })

    expect(restored.getSnapshot().tabs).toHaveLength(0)
    expect(restored.getSnapshot().activeTabId).toBeNull()
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()

    restored.dispose()
  })

  it('restores the start screen when the persisted active index is -1', () => {
    const raw = serializeSessionTabs(
      [
        {
          kind: 'chat',
          layout: {
            root: { type: 'leaf', id: 'pane-old-1', sessionId: 'local::a' },
            focusedPaneId: 'pane-old-1',
            fullscreenPaneId: null,
          },
          context: { serverId: 'local', directory: '/repo' },
        },
      ],
      -1,
    )
    const restored = new SessionTabsStore({ storage: createMemoryStorage(raw) })

    const snapshot = restored.getSnapshot()
    expect(snapshot.tabs).toHaveLength(1)
    expect(snapshot.activeTabId).toBeNull()
    expect(restored.isHome()).toBe(true)
    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()

    restored.dispose()
  })

  it('persists the start screen as active index -1', () => {
    const storage = createMemoryStorage()
    const store = new SessionTabsStore({ storage })
    store.openSession('local::a')
    store.goHome()

    store.flushPersistence()

    expect(parsePersistedSessionTabs(storage.getItem(SESSION_TABS_STORAGE_KEY))?.activeIndex).toBe(-1)

    store.dispose()
  })

  it('debounces writes and flushes pending changes on demand', () => {
    vi.useFakeTimers()
    try {
      const storage = createMemoryStorage()
      const store = new SessionTabsStore({ storage })

      store.openSession('local::a')
      expect(storage.getItem(SESSION_TABS_STORAGE_KEY)).toBeNull()

      vi.advanceTimersByTime(300)
      const written = parsePersistedSessionTabs(storage.getItem(SESSION_TABS_STORAGE_KEY))
      const firstWritten = written?.tabs[0]
      expect(firstWritten?.kind === 'chat' ? firstWritten.layout.root : null).toMatchObject({
        sessionId: 'local::a',
      })

      store.openSession('local::b')
      // 防抖未到点就刷新：flush 必须补上最后一次改动
      store.flushPersistence()
      const flushed = parsePersistedSessionTabs(storage.getItem(SESSION_TABS_STORAGE_KEY))
      expect(flushed?.tabs).toHaveLength(2)
      expect(flushed?.activeIndex).toBe(1)

      store.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps working when storage throws (private mode)', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded')
      },
    }

    const store = new SessionTabsStore({ storage })
    expect(() => {
      store.openSession('local::a')
      store.flushPersistence()
    }).not.toThrow()
    expect(store.getSnapshot().tabs).toHaveLength(1)

    store.dispose()
  })
})

describe('tool tabs', () => {
  let store: SessionTabsStore

  beforeEach(() => {
    paneLayoutStore.reset()
    store = new SessionTabsStore({ storage: null })
  })

  it('opens a tool tab and reports its toolId in the activation', () => {
    const activation = store.openToolTab('password')

    expect(activation.toolId).toBe('password')
    expect(activation.sessionKey).toBeNull()
    expect(activation.paneId).toBeNull()
    expect(activation.context).toEqual({ serverId: null })

    const tab = store.getActiveTab()
    expect(tab?.kind).toBe('tool')
    expect(store.isHome()).toBe(false)
  })

  it('keeps a single tab per tool', () => {
    const first = store.openToolTab('format')
    const second = store.openToolTab('format')

    expect(second.tabId).toBe(first.tabId)
    expect(store.getSnapshot().tabs).toHaveLength(1)

    store.openToolTab('timestamp')
    expect(store.getSnapshot().tabs).toHaveLength(2)
  })

  it('does not let a tool tab host sessions', () => {
    const tool = store.openToolTab('password')
    const activation = store.openSession('local::a')

    expect(activation.toolId).toBeNull()
    expect(activation.tabId).not.toBe(tool.tabId)
    expect(store.getSnapshot().tabs).toHaveLength(2)
    expect(store.findBySession('local::a')?.tabId).toBe(activation.tabId)
  })

  it('clears the focused session when a tool tab becomes active', () => {
    store.openSession('local::a')
    store.openToolTab('format')

    expect(paneLayoutStore.getFocusedSessionId()).toBeNull()
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(1)
  })

  it('restores the previous layout when switching back to the chat tab', () => {
    store.openSession('local::a')
    paneLayoutStore.splitPane(paneLayoutStore.getFocusedPaneId()!, 'horizontal', 'local::b')
    const chatTabId = store.getSnapshot().activeTabId!

    store.openToolTab('format')
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(1)

    store.activateTab(chatTabId)
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(2)
  })

  it('closes to the left neighbour and falls back to the start screen', () => {
    store.openSession('local::a')
    const chatTabId = store.getSnapshot().activeTabId!
    const tool = store.openToolTab('format')

    const activation = store.closeTab(tool.tabId)
    expect(activation?.tabId).toBe(chatTabId)
    expect(store.getSnapshot().tabs).toHaveLength(1)

    const onlyTool = store.openToolTab('timestamp')
    // 先关掉对话标签，只剩工具标签时关闭应该回到起始屏
    store.closeTab(chatTabId)
    expect(store.getSnapshot().tabs).toHaveLength(1)
    expect(store.closeTab(onlyTool.tabId)).toBeNull()
    expect(store.isHome()).toBe(true)
  })

  it('survives session deletion events', () => {
    store.openSession('local::a')
    const tool = store.openToolTab('password')

    store.handleSessionsDeleted(['local::a'])

    expect(store.getSnapshot().tabs.map(tab => tab.id)).toContain(tool.tabId)
  })

  it('supports drag reordering alongside chat tabs', () => {
    store.openSession('local::a')
    const chatTabId = store.getSnapshot().activeTabId!
    const tool = store.openToolTab('password')

    store.moveTab(tool.tabId, chatTabId)
    expect(store.getSnapshot().tabs[0].id).toBe(tool.tabId)
  })

  it('keeps the active chat tab instead of replacing it', () => {
    store.openSession('local::a')
    const chatTabId = store.getSnapshot().activeTabId!

    const activation = store.openToolTab('password')

    expect(activation.tabId).not.toBe(chatTabId)
    expect(store.getSnapshot().tabs).toHaveLength(2)
    // 关掉工具页要能回到原对话
    expect(store.closeTab(activation.tabId)?.tabId).toBe(chatTabId)
  })

  it('persists and restores the tool tab', () => {
    const map = new Map<string, string>()
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value)
      },
    }
    const first = new SessionTabsStore({ storage })
    first.openToolTab('timestamp')
    first.flushPersistence()

    const restored = new SessionTabsStore({ storage })
    const tab = restored.getActiveTab()
    expect(tab?.kind).toBe('tool')
    if (tab?.kind === 'tool') expect(tab.toolId).toBe('timestamp')

    first.dispose()
    restored.dispose()
  })
})
