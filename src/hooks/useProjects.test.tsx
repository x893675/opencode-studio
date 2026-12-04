import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiProject, ApiSession } from '../api'

const projectsState = vi.hoisted(() => ({
  snapshot: {
    projects: [] as ApiProject[],
    pinned: [] as string[],
    hidden: [] as string[],
    aliases: {} as Record<string, string>,
    ready: true,
    loading: false,
    error: null as Error | null,
  },
}))

const indexState = vi.hoisted(() => ({ sessions: [] as ApiSession[] }))
const indexSnapshot = vi.hoisted(() => ({
  get sessions() {
    return indexState.sessions
  },
  hasMore: false,
  ready: true,
  loading: false,
  error: null,
}))
const workspaces = vi.hoisted(() => ({ directories: [] as string[] }))

vi.mock('../store/projectsStore', () => ({
  useProjectsSnapshot: () => projectsState.snapshot,
  projectsStore: { ensure: vi.fn() },
}))

vi.mock('../store/sessionIndexStore', () => ({
  sessionIndexStore: {
    subscribe: () => () => {},
    getSnapshot: () => indexSnapshot,
    ensure: vi.fn(),
  },
}))

vi.mock('../store/serverStore', () => ({
  serverStore: {
    subscribe: () => () => {},
    getActiveServerId: () => 'local',
  },
}))

vi.mock('../utils/perServerStorage', () => ({
  subscribePerServerStorageVersion: () => () => {},
  getStorageVersion: () => 0,
}))

vi.mock('../utils/serverWorkspaces', () => ({
  readServerWorkspaces: () => workspaces.directories,
}))

import { useProjects } from './useProjects'

function project(id: string, canonical: string, active = 0, extra: Partial<ApiProject> = {}): ApiProject {
  return {
    id,
    canonical,
    time: { created: active, updated: active, active },
    sandboxes: [],
    ...extra,
  }
}

function session(id: string, projectID: string, updated: number): ApiSession {
  return {
    id,
    projectID,
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: updated, updated },
    location: { directory: `/w/${projectID}` },
  } as ApiSession
}

describe('useProjects', () => {
  beforeEach(() => {
    projectsState.snapshot = {
      projects: [],
      pinned: [],
      hidden: [],
      aliases: {},
      ready: true,
      loading: false,
      error: null,
    }
    indexState.sessions = []
    workspaces.directories = []
  })

  it('只保留有会话的项目，过滤仅浏览过的目录', () => {
    projectsState.snapshot.projects = [project('a', '/w/a'), project('b', '/w/b')]
    indexState.sessions = [session('s1', 'a', 1_000)]

    const { result } = renderHook(() => useProjects('local'))
    expect(result.current.projects.map(node => node.id)).toEqual(['a'])
  })

  it('排除 global 遗留桶', () => {
    projectsState.snapshot.projects = [project('global', '/w/root'), project('a', '/w/a')]
    indexState.sessions = [session('s1', 'global', 1), session('s2', 'a', 2)]

    const { result } = renderHook(() => useProjects('local'))
    expect(result.current.projects.map(node => node.id)).toEqual(['a'])
  })

  it('置顶的空项目保留并排在前面', () => {
    projectsState.snapshot.projects = [project('a', '/w/a'), project('empty', '/w/empty')]
    projectsState.snapshot.pinned = ['empty']
    indexState.sessions = [session('s1', 'a', 1_000)]

    const { result } = renderHook(() => useProjects('local'))
    expect(result.current.projects.map(node => node.id)).toEqual(['empty', 'a'])
    expect(result.current.projects[0].sessionCount).toBe(0)
  })

  it('同路径的多个 project id 合并成一行并合并会话', () => {
    projectsState.snapshot.projects = [project('git-id', '/w/proj', 500), project('hash-id', '/w/proj/', 100)]
    indexState.sessions = [session('old', 'hash-id', 100), session('new', 'git-id', 500)]

    const { result } = renderHook(() => useProjects('local'))
    expect(result.current.projects).toHaveLength(1)
    expect(result.current.projects[0].samePathProjectIds.sort()).toEqual(['git-id', 'hash-id'])
    expect(result.current.projects[0].sessions.map(item => item.id)).toEqual(['new', 'old'])
    expect(result.current.projects[0].sessionCount).toBe(2)
  })

  it('按最近会话时间倒序；隐藏的项目不出现；别名覆盖显示名', () => {
    projectsState.snapshot.projects = [project('a', '/w/a'), project('b', '/w/b'), project('c', '/w/c')]
    projectsState.snapshot.hidden = ['c']
    projectsState.snapshot.aliases = { b: '别名 B' }
    indexState.sessions = [session('s-a', 'a', 1_000), session('s-b', 'b', 5_000), session('s-c', 'c', 9_000)]

    const { result } = renderHook(() => useProjects('local'))
    expect(result.current.projects.map(node => node.id)).toEqual(['b', 'a'])
    expect(result.current.projects[0].name).toBe('别名 B')
  })

  it('旧 saved-directories 里的空项目仍然保留（迁移期）', () => {
    projectsState.snapshot.projects = [project('legacy', '/w/legacy')]
    workspaces.directories = ['/w/legacy']

    const { result } = renderHook(() => useProjects('local'))
    expect(result.current.projects.map(node => node.id)).toEqual(['legacy'])
  })
})
