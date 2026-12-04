import { fireEvent, render, screen } from '@testing-library/react'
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
  onToggleSidebar: vi.fn(),
}

describe('SidePanel', () => {
  beforeEach(() => {
    projectState.projects = projectNodes
    baseProps.onNewSession.mockReset()
  })

  it('默认在「项目」视图，切到「全部会话」渲染全部会话列表', () => {
    render(<SidePanel {...baseProps} />)

    expect(screen.getByTestId('pane-projects')).toBeInTheDocument()

    fireEvent.click(screen.getByText(i18n.t('chat:sidebar.allSessions')))
    expect(screen.getByTestId('pane-all')).toBeInTheDocument()
  })

  it('项目名只出现在新建会话入口，不再单独占一行选择器', () => {
    render(<SidePanel {...baseProps} />)

    // 新建会话按钮已经写明目标项目；切换项目走列表里的项目行
    const projectButtons = screen.getAllByRole('button', { name: /opencode-studio/ })
    expect(projectButtons).toHaveLength(1)
    expect(projectButtons[0]).toHaveAccessibleName(
      i18n.t('chat:sidebar.newSessionInProject', { name: 'opencode-studio' }),
    )
    expect(screen.queryByRole('button', { name: /main/ })).not.toBeInTheDocument()
  })

  it('没有项目时新建按钮禁用，点击也不会新建', () => {
    projectState.projects = []
    render(<SidePanel {...baseProps} />)

    const button = screen.getByRole('button', { name: i18n.t('chat:sidebar.pickProjectFirst') })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(baseProps.onNewSession).not.toHaveBeenCalled()
  })

  it('新建按钮标明目标项目，点击走新建会话', () => {
    render(<SidePanel {...baseProps} />)

    const label = i18n.t('chat:sidebar.newSessionInProject', { name: 'opencode-studio' })
    const button = screen.getByRole('button', { name: label })
    fireEvent.click(button)
    expect(baseProps.onNewSession).toHaveBeenCalled()
  })
})
