import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import type { ProjectNode } from '../../../hooks/useProjects'
import type { ApiSession } from '../../../api'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const NOW = Date.now()

function makeSession(id: string, projectID: string, age: number, title: string): ApiSession {
  return {
    id,
    projectID,
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: NOW - age, updated: NOW - age },
    location: { directory: '/w/opencode-studio' },
    title,
  } as ApiSession
}

function makeNode(over: {
  id: string
  name: string
  directory: string
  lastActive: number
  pinned?: boolean
  sessions?: ApiSession[]
}): ProjectNode {
  return {
    key: `local::${over.id}`,
    serverId: 'local',
    samePathProjectIds: [over.id],
    vcs: 'git',
    sessionCount: over.sessions?.length ?? 0,
    pinned: false,
    sessions: [],
    ...over,
  }
}

const state = vi.hoisted(() => ({ nodes: [] as ProjectNode[] }))

const projectSessions = vi.hoisted(() => ({
  sessions: [] as ApiSession[],
  isLoading: false,
  isLoadingMore: false,
  hasMore: false,
  loadMore: vi.fn(),
  error: null,
}))

vi.mock('../../../hooks/useProjects', () => ({
  useProjects: () => ({ projects: state.nodes, isLoading: false, error: null }),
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

const olderProjectsLabel = (count: number) => i18n.t('chat:sidebar.loadOlderProjects', { count })
const olderSessionsLabel = (count: number) => i18n.t('chat:sidebar.loadOlderSessions', { count })

beforeEach(() => {
  state.nodes = []
  projectSessions.sessions = []
  projectSessions.hasMore = false
  projectSessions.loadMore.mockReset()
  baseProps.onSelectProject.mockReset()
  baseProps.onNewSessionInProject.mockReset()
})

describe('ProjectsPane', () => {
  it('按项目分组展示会话，空项目给出去新建的提示', () => {
    state.nodes = [
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - 60_000 }),
      makeNode({ id: 'p2', name: 'dotfiles', directory: '/w/dotfiles', lastActive: NOW - HOUR }),
    ]
    projectSessions.sessions = [makeSession('s1', 'p1', 60_000, '重构侧栏')]

    render(<ProjectsPane {...baseProps} />)

    expect(screen.getByText('opencode-studio')).toBeInTheDocument()
    expect(screen.getByText('重构侧栏')).toBeInTheDocument()
    expect(screen.getByText('dotfiles')).toBeInTheDocument()
  })

  it('项目行的 ＋ 在该项目里新建会话', () => {
    state.nodes = [
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - 60_000 }),
    ]

    render(<ProjectsPane {...baseProps} />)

    // 文案随语言变化，按语义找项目行里的 ＋ 按钮
    const buttons = screen.getAllByRole('button', { name: /新建会话|new session/i })
    fireEvent.click(buttons[0])
    expect(baseProps.onNewSessionInProject).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }))
  })

  it('点项目行切到该项目目录', () => {
    state.nodes = [makeNode({ id: 'p2', name: 'dotfiles', directory: '/w/dotfiles', lastActive: NOW - HOUR })]

    render(<ProjectsPane {...baseProps} />)

    fireEvent.click(screen.getByText('dotfiles'))
    expect(baseProps.onSelectProject).toHaveBeenCalledWith(expect.objectContaining({ id: 'p2' }))
  })
})

describe('ProjectsPane 默认只看本周', () => {
  it('「加载更早」的文案插值出条数，而不是原始 key', () => {
    expect(olderProjectsLabel(3)).toMatch(/加载更早的项目（3）|3 older projects/)
    expect(olderSessionsLabel(2)).toMatch(/加载更早的会话（2）|2 older sessions/)
  })

  it('很久没动的项目默认折叠，点「加载更早的项目」才出现', () => {
    state.nodes = [
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - HOUR }),
      makeNode({ id: 'p2', name: 'legacy-app', directory: '/w/legacy', lastActive: NOW - 30 * DAY }),
    ]

    render(<ProjectsPane {...baseProps} />)

    expect(screen.getByText('opencode-studio')).toBeInTheDocument()
    expect(screen.queryByText('legacy-app')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText(olderProjectsLabel(1)))
    expect(screen.getByText('legacy-app')).toBeInTheDocument()
    expect(screen.queryByText(olderProjectsLabel(1))).not.toBeInTheDocument()
  })

  it('置顶项目即使很久没动也始终显示', () => {
    state.nodes = [
      makeNode({ id: 'p2', name: 'dotfiles', directory: '/w/dotfiles', lastActive: NOW - 90 * DAY, pinned: true }),
    ]

    render(<ProjectsPane {...baseProps} />)

    expect(screen.getByText('dotfiles')).toBeInTheDocument()
    expect(screen.queryByText(olderProjectsLabel(1))).not.toBeInTheDocument()
  })

  it('当前项目即使很久没动也始终显示（否则正在看的会话会失去归属）', () => {
    state.nodes = [
      makeNode({ id: 'p9', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - 90 * DAY }),
    ]

    render(<ProjectsPane {...baseProps} />)

    expect(screen.getByText('opencode-studio')).toBeInTheDocument()
    expect(screen.queryByText(olderProjectsLabel(1))).not.toBeInTheDocument()
  })

  it('正在看的旧会话所属项目即使目录没切也始终显示', () => {
    state.nodes = [
      makeNode({
        id: 'p3',
        name: 'podcast-notes',
        directory: '/w/podcast',
        lastActive: NOW - 90 * DAY,
        sessions: [makeSession('s3', 'p3', 90 * DAY, '很久以前的会话')],
      }),
    ]

    render(<ProjectsPane {...baseProps} currentDirectory="/w/elsewhere" selectedSessionId="local::s3" />)

    expect(screen.getByText('podcast-notes')).toBeInTheDocument()
  })

  it('祖先目录项目不再抢当前项目的高亮', () => {
    state.nodes = [
      makeNode({ id: 'home', name: 'zhuxiaowei', directory: '/w/github', lastActive: NOW - HOUR }),
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/github/opencode-studio', lastActive: NOW - HOUR }),
    ]

    render(<ProjectsPane {...baseProps} currentDirectory="/w/github/opencode-studio" />)

    // 只有最深匹配的那个项目算当前
    expect(screen.getByTitle('/w/github/opencode-studio').parentElement).toHaveClass('bg-bg-200/70')
    expect(screen.getByTitle('/w/github').parentElement).not.toHaveClass('bg-bg-200/70')
  })

  it('在项目子目录里开会话时，父项目仍然算当前', () => {
    state.nodes = [
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - HOUR }),
    ]

    render(<ProjectsPane {...baseProps} currentDirectory="/w/opencode-studio/src/features" />)

    expect(screen.getByTitle('/w/opencode-studio').parentElement).toHaveClass('bg-bg-200/70')
  })

  it('7 天窗口豁免只给最深命中的项目，祖先项目照常按时间过滤', () => {
    state.nodes = [
      makeNode({ id: 'home', name: 'zhuxiaowei', directory: '/w', lastActive: NOW - 90 * DAY }),
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - HOUR }),
    ]

    render(<ProjectsPane {...baseProps} currentDirectory="/w/opencode-studio" />)

    expect(screen.getByText('opencode-studio')).toBeInTheDocument()
    expect(screen.queryByText('zhuxiaowei')).not.toBeInTheDocument()
  })

  it('项目下的会话默认只看本周，点「加载更早的会话」才展开', () => {
    state.nodes = [
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - HOUR }),
    ]
    projectSessions.sessions = [
      makeSession('s-new', 'p1', HOUR, '本周的会话'),
      makeSession('s-old', 'p1', 30 * DAY, '上个月的会话'),
    ]

    render(<ProjectsPane {...baseProps} />)

    expect(screen.getByText('本周的会话')).toBeInTheDocument()
    expect(screen.queryByText('上个月的会话')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText(olderSessionsLabel(1)))
    expect(screen.getByText('上个月的会话')).toBeInTheDocument()
  })

  it('正在看的旧会话即使超出本周也留在列表里', () => {
    state.nodes = [
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - HOUR }),
    ]
    projectSessions.sessions = [
      makeSession('s-new', 'p1', HOUR, '本周的会话'),
      makeSession('s-old', 'p1', 30 * DAY, '上个月的会话'),
    ]

    render(<ProjectsPane {...baseProps} selectedSessionId="local::s-old" />)

    expect(screen.getByText('上个月的会话')).toBeInTheDocument()
  })

  it('本周内没有会话时，继续翻服务端下一页', () => {
    state.nodes = [
      makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio', lastActive: NOW - HOUR }),
    ]
    projectSessions.sessions = [makeSession('s-new', 'p1', HOUR, '本周的会话')]
    projectSessions.hasMore = true

    render(<ProjectsPane {...baseProps} />)

    fireEvent.click(screen.getByText(i18n.t('chat:sidebar.loadMoreChats')))
    expect(projectSessions.loadMore).toHaveBeenCalled()
  })

  it('全部会话默认只看本周，点「加载更早的会话」才展开', () => {
    state.nodes = [
      makeNode({
        id: 'p1',
        name: 'opencode-studio',
        directory: '/w/opencode-studio',
        lastActive: NOW - HOUR,
        sessions: [
          makeSession('s-new', 'p1', HOUR, '本周的会话'),
          makeSession('s-old', 'p1', 30 * DAY, '上个月的会话'),
        ],
      }),
    ]

    render(<ProjectsPane {...baseProps} mode="all" />)

    expect(screen.getByText('本周的会话')).toBeInTheDocument()
    expect(screen.queryByText('上个月的会话')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText(olderSessionsLabel(1)))
    expect(screen.getByText('上个月的会话')).toBeInTheDocument()
  })
})
