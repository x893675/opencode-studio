import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectNode } from './useProjects'
import type { ApiSession } from '../api'

const worktrees = vi.hoisted(() => ({
  value: {} as Record<string, Array<{ directory: string; strategy?: string | null }>>,
}))

vi.mock('./useProjectWorktrees', () => ({
  useProjectWorktrees: () => worktrees.value,
}))

import { useCurrentProject } from './useCurrentProject'

function node(id: string, directory: string): ProjectNode {
  return {
    key: `local::${id}`,
    serverId: 'local',
    id,
    samePathProjectIds: [id],
    name: id,
    directory,
    lastActive: 0,
    sessionCount: 0,
    pinned: false,
    sessions: [] as ApiSession[],
  }
}

const projects = [node('home', '/Users/x'), node('app', '/Users/x/work/app'), node('docs', '/Users/x/work/docs')]

describe('useCurrentProject', () => {
  beforeEach(() => {
    worktrees.value = {
      app: [
        { directory: '/Users/x/work/app' },
        { directory: '/Users/x/.local/share/opencode/worktree/abc/tidy-cabin', strategy: 'git' },
      ],
    }
  })

  it('目录在多个项目根之下时取最深的一个', () => {
    const { result } = renderHook(() => useCurrentProject('local', projects, '/Users/x/work/app/src/components'))
    expect(result.current?.id).toBe('app')
  })

  it('worktree 目录在项目根之外，仍归到所属项目', () => {
    const { result } = renderHook(() =>
      useCurrentProject('local', projects, '/Users/x/.local/share/opencode/worktree/abc/tidy-cabin'),
    )
    expect(result.current?.id).toBe('app')
  })

  it('worktree 的子目录算项目根（worktree 只做精确匹配）', () => {
    const { result } = renderHook(() =>
      useCurrentProject('local', projects, '/Users/x/.local/share/opencode/worktree/abc/tidy-cabin/src'),
    )
    expect(result.current?.id).toBe('home')
  })

  it('不属于任何项目时返回 undefined', () => {
    const { result } = renderHook(() => useCurrentProject('local', projects, '/tmp/whatever'))
    expect(result.current).toBeUndefined()
  })

  it('没有当前目录时不判定', () => {
    const { result } = renderHook(() => useCurrentProject('local', projects, undefined))
    expect(result.current).toBeUndefined()
  })
})
