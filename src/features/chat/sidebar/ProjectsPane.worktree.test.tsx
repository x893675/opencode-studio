import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import type { ProjectNode } from '../../../hooks/useProjects'
import type { ApiSession } from '../../../api'

const NOW = Date.now()
const mainCheckoutLabel = i18n.t('chat:sidebar.worktreeMain')
const MINUTE = 60 * 1000

function makeSession(id: string, projectID: string, directory: string, age: number, title: string): ApiSession {
  return {
    id,
    projectID,
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: NOW - age, updated: NOW - age },
    location: { directory },
    title,
  } as ApiSession
}

function makeNode(over: { id: string; name: string; directory: string; sessions?: ApiSession[] }): ProjectNode {
  const { id, name, directory, sessions = [] } = over
  return {
    key: `local::${id}`,
    serverId: 'local',
    id,
    samePathProjectIds: [id],
    name,
    directory,
    vcs: 'git',
    lastActive: NOW - MINUTE,
    sessionCount: sessions.length,
    pinned: false,
    sessions,
  }
}

const state = vi.hoisted(() => ({ nodes: [] as ProjectNode[], currentDirectory: '/w/opencode-studio' }))

const projectSessions = vi.hoisted(() => ({
  sessions: [] as ApiSession[],
  isLoading: false,
  isLoadingMore: false,
  hasMore: false,
  loadMore: vi.fn(),
  error: null,
}))

const worktreesByProject = vi.hoisted(() => ({
  value: {} as Record<string, Array<{ directory: string; strategy?: string | null }>>,
}))

const viewport = vi.hoisted(() => ({ isMobile: false }))

vi.mock('../../../hooks/useProjects', () => ({
  useProjects: () => ({ projects: state.nodes, isLoading: false, error: null }),
}))

vi.mock('../../../hooks/useProjectSessions', () => ({
  useProjectSessions: () => projectSessions,
}))

vi.mock('../../../hooks/useProjectWorktrees', () => ({
  useProjectWorktrees: () => worktreesByProject.value,
}))

vi.mock('../../../hooks/useIsMobile', () => ({
  useIsMobile: () => viewport.isMobile,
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
  selectedSessionId: null as string | null,
  focusedServerId: 'local',
  mode: 'projects' as const,
  onSelectProject: vi.fn(),
  onNewSessionInProject: vi.fn(),
  onOpenProjectDialog: vi.fn(),
  onSelectSession: vi.fn(),
  onRenameSession: vi.fn(),
  onDeleteSession: vi.fn(),
}

const project = makeNode({ id: 'p1', name: 'opencode-studio', directory: '/w/opencode-studio' })
const rootSession = makeSession('s-root', 'p1', '/w/opencode-studio', MINUTE, '菜单栏交互重构')
const worktreeSession = makeSession('s-wt', 'p1', '/w/wt/tidy-cabin', 2 * MINUTE, '重构 review 流程')

beforeEach(() => {
  state.nodes = [project]
  state.currentDirectory = '/w/opencode-studio'
  projectSessions.sessions = [rootSession, worktreeSession]
  worktreesByProject.value = {
    p1: [{ directory: '/w/opencode-studio' }, { directory: '/w/wt/tidy-cabin', strategy: 'git' }],
  }
  viewport.isMobile = false
  baseProps.onNewSessionInProject.mockReset()
})

function renderPane(overrides: Partial<typeof baseProps> = {}) {
  return render(<ProjectsPane {...baseProps} currentDirectory={state.currentDirectory} {...overrides} />)
}

describe('ProjectsPane worktree 二级', () => {
  it('有 worktree 会话时多出「主检出 / worktree」一层，会话各归其位', () => {
    renderPane()

    // 主检出默认展开，worktree 默认收起
    expect(screen.getByText(mainCheckoutLabel)).toBeInTheDocument()
    expect(screen.getByText('菜单栏交互重构')).toBeInTheDocument()
    expect(screen.getByText('tidy-cabin')).toBeInTheDocument()
    expect(screen.queryByText('重构 review 流程')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('tidy-cabin'))
    expect(screen.getByText('重构 review 流程')).toBeInTheDocument()
    // 展开后主检出的会话仍在
    expect(screen.getByText('菜单栏交互重构')).toBeInTheDocument()
  })

  it('项目没有 worktree 时保持扁平，不出现分组层', () => {
    worktreesByProject.value = { p1: [{ directory: '/w/opencode-studio' }] }
    projectSessions.sessions = [rootSession]

    renderPane()

    expect(screen.queryByText(mainCheckoutLabel)).not.toBeInTheDocument()
    expect(screen.getByText('菜单栏交互重构')).toBeInTheDocument()
  })

  it('只有空 worktree 时不出现二级（避免一屏空的 tree / repo）', () => {
    worktreesByProject.value = {
      p1: [
        { directory: '/w/opencode-studio' },
        { directory: '/w/review/lr-1/tree' },
        { directory: '/w/review/lr-2/tree' },
      ],
    }
    projectSessions.sessions = [rootSession]

    renderPane()

    expect(screen.queryByText(mainCheckoutLabel)).not.toBeInTheDocument()
    expect(screen.queryByText('lr-1')).not.toBeInTheDocument()
    expect(screen.getByText('菜单栏交互重构')).toBeInTheDocument()
  })

  it('当前目录是 worktree 时项目仍算「当前」并自动展开', () => {
    state.currentDirectory = '/w/wt/tidy-cabin'

    renderPane()

    // 目录前缀匹配不到（worktree 在项目根之外），靠 worktree 精确匹配才展开
    expect(screen.getByText(mainCheckoutLabel)).toBeInTheDocument()
  })

  it('worktree 行上的 ＋ 在 worktree 目录里新建会话', () => {
    renderPane()

    const row = screen.getByText('tidy-cabin').closest('button') as HTMLElement
    const plus = row.parentElement?.querySelector('button[aria-label*="tidy-cabin"]')
    expect(plus).not.toBeNull()
    fireEvent.click(plus as HTMLElement)

    expect(baseProps.onNewSessionInProject).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'p1' }),
      '/w/wt/tidy-cabin',
    )
  })

  it('移动端不套二级，保持扁平', () => {
    viewport.isMobile = true

    renderPane()

    expect(screen.queryByText(mainCheckoutLabel)).not.toBeInTheDocument()
    expect(screen.queryByText('tidy-cabin')).not.toBeInTheDocument()
    // 扁平模式下 worktree 会话照旧留在同一列
    expect(screen.getByText('菜单栏交互重构')).toBeInTheDocument()
    expect(screen.getByText('重构 review 流程')).toBeInTheDocument()
  })

  it('正在看的 worktree 会话所在分组默认展开', () => {
    renderPane({ selectedSessionId: 'local::s-wt' })

    expect(screen.getByText('重构 review 流程')).toBeInTheDocument()
  })
})
