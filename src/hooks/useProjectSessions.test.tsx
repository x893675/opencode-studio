import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiSession } from '../api'

const listSessionsPage = vi.hoisted(() => vi.fn())
vi.mock('../api', () => ({ listSessionsPage }))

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

vi.mock('../store/sessionIndexStore', () => ({
  sessionIndexStore: {
    subscribe: () => () => {},
    getSnapshot: () => indexSnapshot,
    ensure: vi.fn(),
  },
}))

import { useProjectSessions } from './useProjectSessions'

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

describe('useProjectSessions', () => {
  beforeEach(() => {
    listSessionsPage.mockReset()
    indexState.sessions = []
  })

  it('每个 project id 各拉第一页并合并去重', async () => {
    listSessionsPage.mockImplementation(async ({ project }: { project: string }) =>
      project === 'git-id'
        ? { data: [session('a', 'git-id', 3), session('shared', 'git-id', 2)], next: null }
        : { data: [session('b', 'hash-id', 1), session('shared', 'hash-id', 2)], next: null },
    )

    const { result } = renderHook(() =>
      useProjectSessions({ serverId: 'local', projectIds: ['git-id', 'hash-id'], enabled: true }),
    )

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.sessions.map(item => item.id)).toEqual(['a', 'shared', 'b'])
    expect(listSessionsPage).toHaveBeenCalledWith(expect.objectContaining({ project: 'git-id' }), 'local')
    expect(listSessionsPage).toHaveBeenCalledWith(expect.objectContaining({ project: 'hash-id' }), 'local')
  })

  it('按项目 id 各自续页，hasMore 跟随每个 id 的 cursor', async () => {
    const calls: Array<{ project: string; cursor?: string }> = []
    listSessionsPage.mockImplementation(async (params: { project: string; cursor?: string }) => {
      calls.push(params)
      if (params.project === 'git-id') {
        return params.cursor
          ? { data: [session('old', 'git-id', 1)], next: null }
          : { data: [session('new', 'git-id', 5)], next: 'c1' }
      }
      return { data: [session('hash-only', 'hash-id', 2)], next: null }
    })

    const { result } = renderHook(() =>
      useProjectSessions({ serverId: 'local', projectIds: ['git-id', 'hash-id'], enabled: true }),
    )

    await waitFor(() => expect(result.current.sessions).toHaveLength(2))
    expect(result.current.hasMore).toBe(true)

    await act(() => result.current.loadMore())

    await waitFor(() => expect(result.current.sessions).toHaveLength(3))
    expect(result.current.hasMore).toBe(false)
    expect(calls.filter(call => call.cursor).map(call => ({ project: call.project, cursor: call.cursor }))).toEqual([
      { project: 'git-id', cursor: 'c1' },
    ])
  })

  it('索引里的新会话会合并进来，且不重复', async () => {
    listSessionsPage.mockResolvedValue({ data: [session('s1', 'git-id', 1)], next: null })

    const { result, rerender } = renderHook(() =>
      useProjectSessions({ serverId: 'local', projectIds: ['git-id'], enabled: true }),
    )

    await waitFor(() => expect(result.current.sessions).toHaveLength(1))

    indexState.sessions = [session('s1', 'git-id', 9), session('s2', 'git-id', 10)]
    rerender()

    expect(result.current.sessions.map(item => item.id)).toEqual(['s2', 's1'])
    expect(result.current.sessions[1].time.updated).toBe(9)
  })

  it('不展开时不请求，也不返回会话', () => {
    renderHook(() => useProjectSessions({ serverId: 'local', projectIds: ['git-id'], enabled: false }))
    expect(listSessionsPage).not.toHaveBeenCalled()
  })
})
