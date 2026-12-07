import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { listSessionsPageMock } = vi.hoisted(() => ({ listSessionsPageMock: vi.fn() }))

vi.mock('../../api/session', () => ({
  listSessionsPage: (...args: unknown[]) => listSessionsPageMock(...args),
  getSession: vi.fn(),
}))

vi.mock('../../api/events', () => ({
  subscribeToServerEvents: () => () => {},
}))

vi.mock('../../utils/directoryUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/directoryUtils')>()),
  autoDetectPathStyle: vi.fn(),
}))
import type { Session } from '../../types/api/session'
import type { SessionTab } from '../../store/sessionTabsStore'
import { sessionIndexStore } from '../../store/sessionIndexStore'
import i18n from '../../i18n'
import { SessionTabsBar } from './SessionTabsBar'

function indexSession(id: string, title: string): Session {
  return {
    id,
    projectID: 'project-1',
    location: { directory: '/repo' },
    title,
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: 1, updated: 2 },
  } as Session
}

function makeTab(id: string, sessionId: string | null): SessionTab {
  return {
    kind: 'chat',
    id,
    context: { serverId: 'local', directory: '/repo' },
    layout: {
      root: { type: 'leaf', id: `pane-${id}`, sessionId },
      focusedPaneId: `pane-${id}`,
      fullscreenPaneId: null,
    },
  }
}

const tabs = [makeTab('tab-1', 'local::session-a'), makeTab('tab-2', null)]

const baseProps = {
  tabs,
  activeTabId: 'tab-1',
  onActivate: vi.fn(),
  onClose: vi.fn(),
  onNewTab: vi.fn(),
  onMoveTab: vi.fn(),
  onToggleSidebar: vi.fn(),
  sidebarExpanded: true,
}

describe('SessionTabsBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionIndexStore.reset()
  })

  it('刷新恢复的标签从会话索引取标题', async () => {
    listSessionsPageMock.mockResolvedValue({ data: [indexSession('session-a', '索引里的标题')], next: undefined })
    await sessionIndexStore.ensure('local')

    render(<SessionTabsBar {...baseProps} />)

    expect(screen.getByRole('button', { name: /索引里的标题/ })).toBeInTheDocument()
  })

  it('把折叠按钮放在标签栏最左侧，aria-label 随状态切换', () => {
    const { container, rerender } = render(<SessionTabsBar {...baseProps} />)
    const bar = container.querySelector('[data-session-tabs-bar]')
    const collapseButton = screen.getByRole('button', { name: i18n.t('chat:sidebar.collapseSidebar') })

    expect(bar?.firstElementChild).toBe(collapseButton)
    fireEvent.click(collapseButton)
    expect(baseProps.onToggleSidebar).toHaveBeenCalled()

    rerender(<SessionTabsBar {...baseProps} sidebarExpanded={false} />)
    expect(screen.getByRole('button', { name: i18n.t('chat:sidebar.expandSidebar') })).toBeInTheDocument()
  })

  it('新建按钮紧跟最后一个标签，空标签栏时仍可新建', () => {
    const { container, rerender } = render(<SessionTabsBar {...baseProps} />)
    const lastTab = container.querySelector('[data-session-tab-id="tab-2"]')
    const newTabButton = screen.getByRole('button', { name: i18n.t('chat:tabs.newTab') })

    expect(lastTab?.nextElementSibling).toBe(newTabButton)
    expect(newTabButton.parentElement?.parentElement).toHaveClass('overflow-x-auto')
    fireEvent.click(newTabButton)
    expect(baseProps.onNewTab).toHaveBeenCalledTimes(1)

    rerender(<SessionTabsBar {...baseProps} tabs={[]} activeTabId={null} />)
    const emptyNewTabButton = screen.getByRole('button', { name: i18n.t('chat:tabs.newTab') })
    expect(emptyNewTabButton.parentElement?.firstElementChild).toBe(emptyNewTabButton)
    fireEvent.click(emptyNewTabButton)
    expect(baseProps.onNewTab).toHaveBeenCalledTimes(2)
  })

  it('点击标签行本身也能激活（pointer capture 会把 click 派发到行，而不是里面的按钮）', () => {
    render(<SessionTabsBar {...baseProps} />)

    fireEvent.click(document.querySelector('[data-session-tab-id="tab-2"]')!)

    expect(baseProps.onActivate).toHaveBeenCalledWith('tab-2')
  })

  it('点击标签激活，× 与中键关闭', () => {
    render(<SessionTabsBar {...baseProps} />)

    fireEvent.click(screen.getByRole('button', { name: /session-a/ }))
    expect(baseProps.onActivate).toHaveBeenCalledWith('tab-1')

    fireEvent.click(screen.getAllByRole('button', { name: i18n.t('chat:tabs.closeTab') })[0])
    expect(baseProps.onClose).toHaveBeenCalledWith('tab-1')

    const tabItem = document.querySelector('[data-session-tab-id="tab-2"]')!
    fireEvent.mouseDown(tabItem, { button: 1 })
    expect(baseProps.onClose).toHaveBeenCalledWith('tab-2')
  })

  it('空白标签显示「新对话」，新建按钮触发 onNewTab', () => {
    render(<SessionTabsBar {...baseProps} />)

    expect(screen.getByRole('button', { name: new RegExp(i18n.t('chat:tabs.untitled')) })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:tabs.newTab') }))
    expect(baseProps.onNewTab).toHaveBeenCalled()
  })

  it('运行中的会话让标签显示圆点', () => {
    const { container } = render(<SessionTabsBar {...baseProps} busySessionIds={new Set(['local::session-a'])} />)

    expect(container.querySelector('[data-session-tab-id="tab-1"] [data-tab-busy-dot]')).not.toBeNull()
    expect(container.querySelector('[data-session-tab-id="tab-2"] [data-tab-busy-dot]')).toBeNull()
  })

  it('双击标签进入重命名，回车提交新标题', () => {
    const onRenameTab = vi.fn()
    render(<SessionTabsBar {...baseProps} onRenameTab={onRenameTab} />)

    fireEvent.doubleClick(document.querySelector('[data-session-tab-id="tab-1"]')!)

    const input = screen.getByRole('textbox', { name: i18n.t('chat:tabs.rename') })
    expect(input).toHaveValue('session-a')

    fireEvent.change(input, { target: { value: '重命名后的标题' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onRenameTab).toHaveBeenCalledWith('tab-1', '重命名后的标题')
    expect(screen.queryByRole('textbox', { name: i18n.t('chat:tabs.rename') })).toBeNull()
  })

  it('重命名按 Escape 取消，不触发提交', () => {
    const onRenameTab = vi.fn()
    render(<SessionTabsBar {...baseProps} onRenameTab={onRenameTab} />)

    fireEvent.doubleClick(document.querySelector('[data-session-tab-id="tab-1"]')!)
    const input = screen.getByRole('textbox', { name: i18n.t('chat:tabs.rename') })
    fireEvent.change(input, { target: { value: 'discarded' } })
    fireEvent.keyDown(input, { key: 'Escape' })

    expect(onRenameTab).not.toHaveBeenCalled()
    expect(screen.queryByRole('textbox', { name: i18n.t('chat:tabs.rename') })).toBeNull()
  })

  it('空白标签不能重命名（没有会话可写回）', () => {
    render(<SessionTabsBar {...baseProps} onRenameTab={vi.fn()} />)

    fireEvent.doubleClick(document.querySelector('[data-session-tab-id="tab-2"]')!)

    expect(screen.queryByRole('textbox', { name: i18n.t('chat:tabs.rename') })).toBeNull()
  })

  it('右键菜单提供关闭其他 / 关闭右侧，并触发对应回调', () => {
    const onCloseOthers = vi.fn()
    const onCloseToRight = vi.fn()
    render(<SessionTabsBar {...baseProps} onCloseOthers={onCloseOthers} onCloseToRight={onCloseToRight} />)

    fireEvent.contextMenu(document.querySelector('[data-session-tab-id="tab-1"]')!)

    const closeOthers = screen.getByRole('menuitem', { name: i18n.t('chat:tabs.closeOthers') })
    expect(closeOthers).toBeEnabled()
    // tab-1 右侧还有 tab-2
    expect(screen.getByRole('menuitem', { name: i18n.t('chat:tabs.closeRight') })).toBeEnabled()

    fireEvent.click(closeOthers)
    expect(onCloseOthers).toHaveBeenCalledWith('tab-1')
    expect(document.querySelector('[data-session-tabs-menu]')).toBeNull()
  })

  it('最右侧标签的「关闭右侧」置灰，唯一标签的「关闭其他」置灰', () => {
    render(<SessionTabsBar {...baseProps} onCloseOthers={vi.fn()} onCloseToRight={vi.fn()} />)

    fireEvent.contextMenu(document.querySelector('[data-session-tab-id="tab-2"]')!)
    expect(screen.getByRole('menuitem', { name: i18n.t('chat:tabs.closeRight') })).toBeDisabled()

    fireEvent.keyDown(document, { key: 'Escape' })

    render(<SessionTabsBar {...baseProps} tabs={[tabs[0]]} onCloseOthers={vi.fn()} onCloseToRight={vi.fn()} />)
    const onlyTab = document.querySelectorAll('[data-session-tab-id="tab-1"]')
    fireEvent.contextMenu(onlyTab[onlyTab.length - 1]!)
    const items = screen.getAllByRole('menuitem', { name: i18n.t('chat:tabs.closeOthers') })
    expect(items[items.length - 1]).toBeDisabled()
  })

  it('双 pane 标题按「项目图标 + 会话A|会话B」拼接，聚焦 pane 加亮', async () => {
    listSessionsPageMock.mockResolvedValue({
      data: [indexSession('session-a', '会话A'), indexSession('session-b', '会话B')],
      next: undefined,
    })
    await sessionIndexStore.ensure('local')

    const splitTab: SessionTab = {
      kind: 'chat',
      id: 'tab-split',
      context: { serverId: 'local', directory: '/repo' },
      layout: {
        root: {
          type: 'split',
          id: 'split-1',
          direction: 'horizontal',
          ratio: 0.5,
          first: { type: 'leaf', id: 'pane-a', sessionId: 'local::session-a' },
          second: { type: 'leaf', id: 'pane-b', sessionId: 'local::session-b' },
        },
        focusedPaneId: 'pane-b',
        fullscreenPaneId: null,
      },
    }

    const { container } = render(<SessionTabsBar {...baseProps} tabs={[splitTab]} activeTabId="tab-split" />)

    const segments = [...container.querySelectorAll('[data-tab-title-segment]')]
    expect(segments.map(segment => segment.textContent)).toEqual(['会话A', '会话B'])
    // 聚焦 pane（右侧）的那一段才是高亮段
    expect(segments[1].getAttribute('data-tab-title-focused')).not.toBeNull()
    expect(segments[0].getAttribute('data-tab-title-focused')).toBeNull()

    // 项目图标 + 完整标题进 tooltip / aria-label
    expect(container.querySelector('[data-project-badge]')?.textContent).toBe('R')
    const row = container.querySelector('[data-session-tab-id="tab-split"]')!
    expect(row.getAttribute('title')).toContain('会话A')
    expect(row.getAttribute('title')).toContain(`会话B（${i18n.t('chat:tabs.current')}）`)
    expect(screen.getByRole('button', { name: /repo · 会话A \| 会话B/ })).toBeInTheDocument()
  })

  it('还没创建会话的空 pane 不参与标题，但标签会提示仍有分屏', async () => {
    listSessionsPageMock.mockResolvedValue({ data: [indexSession('session-a', '会话A')], next: undefined })
    await sessionIndexStore.ensure('local')

    const splitTab: SessionTab = {
      kind: 'chat',
      id: 'tab-split',
      context: { serverId: 'local', directory: '/repo' },
      layout: {
        root: {
          type: 'split',
          id: 'split-1',
          direction: 'horizontal',
          ratio: 0.5,
          first: { type: 'leaf', id: 'pane-a', sessionId: 'local::session-a' },
          second: { type: 'leaf', id: 'pane-b', sessionId: null },
        },
        focusedPaneId: 'pane-a',
        fullscreenPaneId: null,
      },
    }

    const { container } = render(<SessionTabsBar {...baseProps} tabs={[splitTab]} activeTabId="tab-split" />)

    expect([...container.querySelectorAll('[data-tab-title-segment]')].map(segment => segment.textContent)).toEqual([
      '会话A',
    ])
    expect(container.querySelector('[data-session-tab-split-hint]')).not.toBeNull()
    expect(container.querySelector('[data-session-tab-id="tab-split"]')!.getAttribute('title')).not.toContain('新对话')
  })

  it('复合标题下双击重命名聚焦 pane 的会话', async () => {
    listSessionsPageMock.mockResolvedValue({
      data: [indexSession('session-a', '会话A'), indexSession('session-b', '会话B')],
      next: undefined,
    })
    await sessionIndexStore.ensure('local')

    const splitTab: SessionTab = {
      kind: 'chat',
      id: 'tab-split',
      context: { serverId: 'local', directory: '/repo' },
      layout: {
        root: {
          type: 'split',
          id: 'split-1',
          direction: 'horizontal',
          ratio: 0.5,
          first: { type: 'leaf', id: 'pane-a', sessionId: 'local::session-a' },
          second: { type: 'leaf', id: 'pane-b', sessionId: 'local::session-b' },
        },
        focusedPaneId: 'pane-b',
        fullscreenPaneId: null,
      },
    }

    const onRenameTab = vi.fn()
    render(<SessionTabsBar {...baseProps} tabs={[splitTab]} activeTabId="tab-split" onRenameTab={onRenameTab} />)

    fireEvent.doubleClick(document.querySelector('[data-session-tab-id="tab-split"]')!)

    // 预填聚焦 pane 的标题，而不是整串复合标题
    expect(screen.getByRole('textbox', { name: i18n.t('chat:tabs.rename') })).toHaveValue('会话B')
  })
})

describe('SessionTabsBar tool tabs', () => {
  it('renders the tool title and icon without a project badge', () => {
    const toolTab: SessionTab = { kind: 'tool', id: 'tab-tool', toolId: 'timestamp' }
    const { container } = render(
      <SessionTabsBar {...baseProps} tabs={[toolTab]} activeTabId="tab-tool" busySessionIds={new Set()} />,
    )

    expect(screen.getByRole('button', { name: i18n.t('tools:timestamp.title') })).toBeInTheDocument()
    expect(container.querySelector('[data-project-badge]')).toBeNull()
  })

  it('does not offer rename for tool tabs', () => {
    const toolTab: SessionTab = { kind: 'tool', id: 'tab-tool', toolId: 'password' }
    render(<SessionTabsBar {...baseProps} tabs={[toolTab]} activeTabId="tab-tool" onRenameTab={vi.fn()} />)

    fireEvent.contextMenu(document.querySelector('[data-session-tab-id="tab-tool"]')!)
    expect(screen.queryByRole('menuitem', { name: i18n.t('chat:tabs.rename') })).toBeNull()
    expect(screen.getByRole('menuitem', { name: i18n.t('chat:tabs.closeOthers') })).toBeInTheDocument()
  })

  it('activates and closes tool tabs like chat tabs', () => {
    const toolTab: SessionTab = { kind: 'tool', id: 'tab-tool', toolId: 'format' }
    render(<SessionTabsBar {...baseProps} tabs={[toolTab]} activeTabId="tab-tool" />)

    fireEvent.click(document.querySelector('[data-session-tab-id="tab-tool"]')!)
    expect(baseProps.onActivate).toHaveBeenCalledWith('tab-tool')

    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:tabs.closeTab') }))
    expect(baseProps.onClose).toHaveBeenCalledWith('tab-tool')
  })
})
