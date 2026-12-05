import { beforeEach, describe, expect, it, vi } from 'vitest'

const listWorktreeEntries = vi.hoisted(() => vi.fn())
const removeWorktree = vi.hoisted(() => vi.fn())
vi.mock('../api/worktree', () => ({ listWorktreeEntries, removeWorktree }))

interface WorktreeEventCallbacks {
  onWorktreeUpdated?: (data: { projectID: string }) => void
  onWorktreeResolved?: (data: { projectID: string; previous: string }) => void
}

const eventCallbacks = vi.hoisted(() => ({ current: null as WorktreeEventCallbacks | null }))
const subscribeToServerEvents = vi.hoisted(() =>
  vi.fn((_serverId: string, callbacks: WorktreeEventCallbacks) => {
    eventCallbacks.current = callbacks
    return () => {
      eventCallbacks.current = null
    }
  }),
)
vi.mock('../api/events', () => ({ subscribeToServerEvents }))

import { worktreeStore } from './worktreeStore'

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

describe('worktreeStore', () => {
  beforeEach(() => {
    worktreeStore.reset()
    listWorktreeEntries.mockReset()
    removeWorktree.mockReset()
    subscribeToServerEvents.mockClear()
    eventCallbacks.current = null
  })

  it('TTL 内同一项目只请求一次，并发 ensure 复用同一个请求', async () => {
    listWorktreeEntries.mockResolvedValue([{ directory: '/w/p' }, { directory: '/w/wt-a' }])

    worktreeStore.ensure('local', ['p1', 'p1'])
    worktreeStore.ensure('local', ['p1'])
    await flush()

    expect(listWorktreeEntries).toHaveBeenCalledTimes(1)
    expect(listWorktreeEntries).toHaveBeenCalledWith('p1', 'local')
    expect(worktreeStore.get('local', 'p1').map(item => item.directory)).toEqual(['/w/p', '/w/wt-a'])

    // TTL 内再次 ensure 不再发请求
    worktreeStore.ensure('local', ['p1'])
    await flush()
    expect(listWorktreeEntries).toHaveBeenCalledTimes(1)
  })

  it('多个项目各发一次请求，未看过的项目返回空数组', async () => {
    listWorktreeEntries.mockImplementation(async (projectId: string) => [{ directory: `/w/${projectId}` }])

    worktreeStore.ensure('local', ['p1', 'p2'])
    await flush()

    expect(listWorktreeEntries).toHaveBeenCalledTimes(2)
    expect(worktreeStore.get('local', 'p2')).toHaveLength(1)
    expect(worktreeStore.get('local', 'unknown')).toEqual([])
  })

  it('worktree.updated 事件让对应项目失效并重拉', async () => {
    listWorktreeEntries.mockResolvedValue([{ directory: '/w/p' }])

    worktreeStore.ensure('local', ['p1'])
    await flush()
    expect(listWorktreeEntries).toHaveBeenCalledTimes(1)
    expect(eventCallbacks.current?.onWorktreeUpdated).toBeTypeOf('function')

    listWorktreeEntries.mockResolvedValue([{ directory: '/w/p' }, { directory: '/w/wt-new' }])
    eventCallbacks.current?.onWorktreeUpdated?.({ projectID: 'p1' })
    await flush()

    expect(listWorktreeEntries).toHaveBeenCalledTimes(2)
    expect(worktreeStore.get('local', 'p1')).toHaveLength(2)
  })

  it('worktree.resolved 同时失效新旧项目', async () => {
    listWorktreeEntries.mockResolvedValue([])

    worktreeStore.ensure('local', ['p1', 'p2'])
    await flush()
    expect(listWorktreeEntries).toHaveBeenCalledTimes(2)

    eventCallbacks.current?.onWorktreeResolved?.({ projectID: 'p1', previous: 'p2' })
    await flush()

    expect(listWorktreeEntries).toHaveBeenCalledTimes(4)
    expect(listWorktreeEntries.mock.calls.map(call => call[0]).sort()).toEqual(['p1', 'p1', 'p2', 'p2'])
  })

  it('remove 先调 API 再刷新列表', async () => {
    listWorktreeEntries.mockResolvedValue([{ directory: '/w/p' }, { directory: '/w/wt-a' }])
    removeWorktree.mockResolvedValue(true)

    worktreeStore.ensure('local', ['p1'])
    await flush()

    await worktreeStore.remove('local', 'p1', '/w/wt-a')
    await flush()

    expect(removeWorktree).toHaveBeenCalledWith({ projectID: 'p1', directory: '/w/wt-a', force: false }, 'local')
    expect(listWorktreeEntries).toHaveBeenCalledTimes(2)
  })

  it('请求失败时保留上一次的列表，并短暂重试', async () => {
    listWorktreeEntries.mockResolvedValue([{ directory: '/w/wt-a' }])
    worktreeStore.ensure('local', ['p1'])
    await flush()
    expect(worktreeStore.get('local', 'p1')).toHaveLength(1)

    vi.useFakeTimers()
    try {
      listWorktreeEntries.mockRejectedValue(new Error('boom'))
      eventCallbacks.current?.onWorktreeUpdated?.({ projectID: 'p1' })
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersByTimeAsync(800)
      await vi.advanceTimersByTimeAsync(2_000)

      // 首次 + 两次退避重试，全部失败也不清空已有数据
      expect(listWorktreeEntries).toHaveBeenCalledTimes(4)
      expect(worktreeStore.get('local', 'p1')).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('ensure 会为每台 server 各订阅一次事件', async () => {
    listWorktreeEntries.mockResolvedValue([])
    worktreeStore.ensure('local', ['p1'])
    worktreeStore.ensure('local', ['p2'])
    worktreeStore.ensure('remote', ['p1'])
    await flush()

    expect(subscribeToServerEvents).toHaveBeenCalledTimes(2)
    expect(subscribeToServerEvents.mock.calls.map(call => call[0]).sort()).toEqual(['local', 'remote'])
  })
})
