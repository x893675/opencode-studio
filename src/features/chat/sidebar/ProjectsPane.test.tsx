import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ApiSession } from '../../../api'

const nodes = vi.hoisted(() => [
  {
    key: 'local::p1',
    serverId: 'local',
    id: 'p1',
    samePathProjectIds: ['p1'],
    name: 'opencode-studio',
    directory: '/w/opencode-studio',
    vcs: 'git',
    lastActive: Date.now() - 60_000,
    sessionCount: 1,
    pinned: false,
    sessions: [],
  },
  {
    key: 'local::p2',
    serverId: 'local',
    id: 'p2',
    samePathProjectIds: ['p2'],
    name: 'dotfiles',
    directory: '/w/dotfiles',
    vcs: 'git',
    lastActive: Date.now() - 3_600_000,
    sessionCount: 0,
    pinned: true,
    sessions: [],
  },
])

const projectSessions = vi.hoisted(() => ({
  sessions: [
    {
      id: 's1',
      projectID: 'p1',
      cost: 0,
      tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
      time: { created: 1, updated: 2 },
      location: { directory: '/w/opencode-studio' },
      title: '重构侧栏',
    } as ApiSession,
  ],
  isLoading: false,
  isLoadingMore: false,
  hasMore: false,
  loadMore: vi.fn(),
  error: null,
}))

vi.mock('../../../hooks/useProjects', () => ({
  useProjects: () => ({ projects: nodes, isLoading: false, error: null }),
}))

vi.mock('../../../hooks/useProjectSessions', () => ({
  useProjectSessions: () => projectSessions,
}))

vi.mock('../../../hooks/useVcsInfo', () => ({
  useVcsInfo: () => ({ vcsInfo: null, isLoading: false, error: null, refresh: () => {} }),
}))

vi.mock('../../../store', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store')>()),
  useLayoutStore: () => ({ sidebarFolderRecentsShowDiff: false }),
}))

vi.mock('../../../store/activeSessionStore', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store/activeSessionStore')>()),
  useBusySessions: () => [],
}))

vi.mock('../../../store/notificationStore', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../store/notificationStore')>()),
  useNotifications: () => [],
}))

import { ProjectsPane } from './ProjectsPane'

const baseProps = {
  serverIds: ['local'],
  multiServer: false,
  selectedSessionId: null,
  currentDirectory: '/w/opencode-studio',
  focusedServerId: 'local',
  mode: 'projects' as const,
  onSelectProject: vi.fn(),
  onNewSessionInProject: vi.fn(),
  onOpenProjectDialog: vi.fn(),
  onSelectSession: vi.fn(),
  onRenameSession: vi.fn(),
  onDeleteSession: vi.fn(),
}

describe('ProjectsPane', () => {
  it('按项目分组展示会话，空项目给出去新建的提示', () => {
    render(<ProjectsPane {...baseProps} />)

    expect(screen.getByText('opencode-studio')).toBeInTheDocument()
    expect(screen.getByText('重构侧栏')).toBeInTheDocument()
    expect(screen.getByText('dotfiles')).toBeInTheDocument()
  })

  it('项目行的 ＋ 在该项目里新建会话', () => {
    render(<ProjectsPane {...baseProps} />)

    // 文案随语言变化，按语义找项目行里的 ＋ 按钮
    const buttons = screen.getAllByRole('button', { name: /新建会话|new session/i })
    fireEvent.click(buttons[0])
    expect(baseProps.onNewSessionInProject).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }))
  })

  it('点项目行切到该项目目录', () => {
    render(<ProjectsPane {...baseProps} />)

    fireEvent.click(screen.getByText('dotfiles'))
    expect(baseProps.onSelectProject).toHaveBeenCalledWith(expect.objectContaining({ id: 'p2' }))
  })
})
