import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectNode } from '../../../hooks/useProjects'

const projectNodes: ProjectNode[] = [
  {
    key: 'local::p1',
    serverId: 'local',
    id: 'p1',
    samePathProjectIds: ['p1'],
    name: 'opencode-studio',
    directory: '/w/opencode-studio',
    vcs: 'git',
    lastActive: 1,
    sessionCount: 0,
    pinned: false,
    sessions: [],
  },
]

vi.mock('../../../hooks/useDirectory', () => ({
  useDirectory: () => ({ currentDirectory: '/w/opencode-studio', setCurrentDirectory: vi.fn() }),
}))

const projectState = vi.hoisted(() => ({ projects: [] as unknown[] }))

vi.mock('../../../hooks/useProjects', () => ({
  useProjects: () => ({ projects: projectState.projects, isLoading: false, error: null }),
}))

vi.mock('../../../hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../hooks')>()),
  useDirectory: () => ({ currentDirectory: '/w/opencode-studio', setCurrentDirectory: vi.fn() }),
  useKeybindingLabel: () => '⌘N',
  useVcsInfo: () => ({ vcsInfo: { branch: { current: 'main' } }, isLoading: false, error: null }),
}))

vi.mock('../../../store', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store')>()),
  useLayoutStore: () => ({ sidebarShowChildSessions: false }),
  childSessionStore: {
    subscribe: () => () => {},
    getVersion: () => 0,
    getChildSessions: () => [],
  },
}))

vi.mock('../../../store/activeSessionStore', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store/activeSessionStore')>()),
  useBusySessions: () => [],
  useBusyCount: () => 0,
}))

vi.mock('../../../store/notificationStore', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store/notificationStore')>()),
  useNotifications: () => [],
  useUnreadNotificationCount: () => 0,
  notificationStore: {
    ...(await importOriginal<typeof import('../../../store/notificationStore')>()),
    markAllRead: vi.fn(),
  },
}))

vi.mock('../../../contexts/useSessionContext', () => ({
  useSessionContext: () => ({ sessions: [], search: '', setSearch: vi.fn(), refresh: vi.fn() }),
}))

vi.mock('../../../store/pinnedSessionsStore', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store/pinnedSessionsStore')>()),
  usePinnedSessionEntries: () => [],
}))

vi.mock('../../../store/projectsStore', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store/projectsStore')>()),
  projectsStore: { hide: vi.fn(), togglePin: vi.fn(), setAlias: vi.fn() },
}))

// 子组件单独测过，这里只验证 SidePanel 的接线与文案
vi.mock('./ProjectsPane', () => ({
  ProjectsPane: ({ mode }: { mode: string }) => <div data-testid={`pane-${mode}`} />,
}))

vi.mock('./SearchResults', () => ({
  SearchResults: () => <div data-testid="search-results" />,
}))

import i18n from '../../../i18n'
import { SidePanel } from './SidePanel'

projectState.projects = projectNodes

const baseProps = {
  onNewSession: vi.fn(),
  onSelectSession: vi.fn(),
  selectedSessionId: null,
  onAddProject: vi.fn(),
  onGoHome: vi.fn(),
}

describe('SidePanel', () => {
  beforeEach(() => {
    projectState.projects = projectNodes
    baseProps.onNewSession.mockReset()
    baseProps.onGoHome.mockReset()
  })

  it('默认在「项目」视图，切到「全部会话」渲染全部会话列表', () => {
    render(<SidePanel {...baseProps} />)

    expect(screen.getByTestId('pane-projects')).toBeInTheDocument()

    fireEvent.click(screen.getByText(i18n.t('chat:sidebar.allSessions')))
    expect(screen.getByTestId('pane-all')).toBeInTheDocument()
  })

  it('项目名只出现在竖条的新建会话入口，不再单独占一行选择器', () => {
    render(<SidePanel {...baseProps} />)

    // 新建会话按钮已经写明目标项目；切换项目走列表里的项目行
    // 面板里不再重复「在 xxx 新建会话」，入口只在竖条
    const projectButtons = screen.getAllByRole('button', { name: /opencode-studio/ })
    expect(projectButtons).toHaveLength(1)
    expect(projectButtons[0]).toHaveAccessibleName(
      i18n.t('chat:sidebar.newSessionInProject', { name: 'opencode-studio' }),
    )
    expect(screen.queryByRole('button', { name: /main/ })).not.toBeInTheDocument()
  })

  it('面板顶部是搜索框，没有重复的新建会话入口', () => {
    const { container } = render(<SidePanel {...baseProps} />)

    const panel = container.querySelector('[data-sidebar-panel]')!
    expect(panel.querySelector('input[name="sidebar-chat-search"]')).not.toBeNull()
    expect(
      within(panel as HTMLElement).queryByRole('button', {
        name: i18n.t('chat:sidebar.newSessionInProject', { name: 'opencode-studio' }),
      }),
    ).toBeNull()
    // 搜索框是面板里第一个可聚焦控件
    expect(within(panel as HTMLElement).getAllByRole('textbox')[0]).toBe(
      panel.querySelector('input[name="sidebar-chat-search"]'),
    )
  })

  it('没有项目时新建按钮禁用，点击也不会新建', () => {
    projectState.projects = []
    render(<SidePanel {...baseProps} />)

    const [button] = screen.getAllByRole('button', { name: i18n.t('chat:sidebar.pickProjectFirst') })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(baseProps.onNewSession).not.toHaveBeenCalled()
  })

  it('竖条常驻：logo 回到起始屏，搜索只保留在上移后的展开面板中', () => {
    const { container, rerender } = render(<SidePanel {...baseProps} isExpanded={true} />)

    const homeButton = screen.getByRole('button', { name: i18n.t('chat:sidebar.home', { defaultValue: '返回首页' }) })
    // logo 直接用 public/opencode.svg，不再手画
    expect(homeButton.querySelector('img')?.getAttribute('src')).toBe('/opencode.svg')
    // 点 logo 只是回起始屏，不新建会话、也不整页跳转
    fireEvent.click(homeButton)
    expect(baseProps.onGoHome).toHaveBeenCalledTimes(1)
    expect(baseProps.onNewSession).not.toHaveBeenCalled()
    expect(container.querySelector('[data-sidebar-rail]')).not.toBeNull()
    expect(container.querySelector('[data-sidebar-panel]')?.hasAttribute('inert')).toBe(false)
    expect(container.querySelector('[data-sidebar-panel]')).not.toHaveClass('pt-3')
    expect(screen.getByRole('textbox', { name: i18n.t('chat:sidebar.searchChats') })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: i18n.t('chat:sidebar.searchChats') })).not.toBeInTheDocument()

    rerender(<SidePanel {...baseProps} isExpanded={false} />)

    const panel = container.querySelector('[data-sidebar-panel]')
    expect(panel?.hasAttribute('inert')).toBe(true)
    expect(container.querySelector('[data-sidebar-rail]')).not.toBeNull()
    // 面板里不再有折叠按钮
    expect(screen.queryByRole('button', { name: i18n.t('chat:sidebar.collapseSidebar') })).not.toBeInTheDocument()

    expect(screen.queryByRole('button', { name: i18n.t('chat:sidebar.searchChats') })).not.toBeInTheDocument()
  })

  it('新建按钮标明目标项目，点击走新建会话', () => {
    render(<SidePanel {...baseProps} />)

    const label = i18n.t('chat:sidebar.newSessionInProject', { name: 'opencode-studio' })
    const [button] = screen.getAllByRole('button', { name: label })
    fireEvent.click(button)
    expect(baseProps.onNewSession).toHaveBeenCalled()
  })

  it('移动端没有竖条：顶栏提供新建与工具入口，底部保留设置入口', () => {
    const onCloseMobile = vi.fn()
    const onOpenTool = vi.fn()
    const onOpenSettings = vi.fn()
    const { container } = render(
      <SidePanel
        {...baseProps}
        isMobile
        onCloseMobile={onCloseMobile}
        onOpenTool={onOpenTool}
        onOpenSettings={onOpenSettings}
      />,
    )

    expect(container.querySelector('[data-sidebar-rail]')).toBeNull()

    fireEvent.click(
      screen.getByRole('button', { name: i18n.t('chat:sidebar.newSessionInProject', { name: 'opencode-studio' }) }),
    )
    expect(baseProps.onNewSession).toHaveBeenCalledTimes(1)
    expect(onCloseMobile).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: i18n.t('tools:password.title') }))
    expect(onOpenTool).toHaveBeenCalledWith('password')
    expect(onCloseMobile).toHaveBeenCalledTimes(2)

    // 设置按钮打开菜单，菜单里的「设置」进入设置页
    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:sidebar.settings') }))
    const settingsItems = screen.getAllByText(i18n.t('chat:sidebar.settings'))
    fireEvent.click(settingsItems[settingsItems.length - 1])
    expect(onOpenSettings).toHaveBeenCalledTimes(1)
  })
})
