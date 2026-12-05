// ============================================
// WorktreeStore — 每个项目下的 worktree 目录
//
// 为什么要单独一层：`worktree.list` 按 projectID 请求，而侧栏要在一个列表里
// 同时渲染多个项目。缓存按 `${serverId}\0${projectId}` 存，TTL 内复用、
// 并发去重；`worktree.updated` / `worktree.resolved` 事件到达时失效并重拉。
//
// TTL 取 5 分钟而不是项目列表的 60 秒：这是「项目之外」的目录信息，
// 变化基本都由事件驱动，轮询太勤只是在每台 server 上刷 N 个请求。
// ============================================

import { listWorktreeEntries, removeWorktree } from '../api/worktree'
import { subscribeToServerEvents } from '../api/events'
import type { WorktreeDirectory } from '../types/api/worktree'

const TTL_MS = 5 * 60_000
const RETRY_DELAYS_MS = [800, 2_000]

const EMPTY: WorktreeDirectory[] = []

interface Entry {
  items: WorktreeDirectory[]
  fetchedAt: number
  error: Error | null
  loading: Promise<void> | null
}

type Listener = () => void

function entryKey(serverId: string, projectId: string): string {
  return `${serverId}\0${projectId}`
}

class WorktreeStore {
  private entries = new Map<string, Entry>()
  /** 每台 server 被「看过」的项目：事件到达时据此决定要不要重拉 */
  private watched = new Map<string, Set<string>>()
  private unsubscribers = new Map<string, () => void>()
  private listeners = new Set<Listener>()
  private version = 0

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getVersion = (): number => this.version

  private notify(): void {
    this.version += 1
    this.listeners.forEach(listener => listener())
  }

  /** 某项目当前已缓存的 worktree 列表（未加载过时是空数组） */
  get = (serverId: string, projectId: string): WorktreeDirectory[] => {
    return this.entries.get(entryKey(serverId, projectId))?.items ?? EMPTY
  }

  /**
   * 确保若干项目的 worktree 列表可用。
   *
   * 只对「没加载过 / 已过期」的项目发请求；正在请求中的直接复用同一个 Promise。
   */
  ensure = (serverId: string, projectIds: readonly string[]): void => {
    if (projectIds.length === 0) return
    const watched = this.watched.get(serverId) ?? new Set<string>()
    for (const projectId of projectIds) watched.add(projectId)
    this.watched.set(serverId, watched)
    this.attachEvents(serverId)

    const now = Date.now()
    for (const projectId of projectIds) {
      const key = entryKey(serverId, projectId)
      let entry = this.entries.get(key)
      if (!entry) {
        entry = { items: EMPTY, fetchedAt: 0, error: null, loading: null }
        this.entries.set(key, entry)
      }
      if (entry.loading) continue
      if (entry.fetchedAt && now - entry.fetchedAt < TTL_MS) continue
      void this.load(serverId, projectId, entry)
    }
  }

  private async load(serverId: string, projectId: string, entry: Entry): Promise<void> {
    const request = (async () => {
      let lastError: unknown
      for (const delay of [0, ...RETRY_DELAYS_MS]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay))
        try {
          entry.items = await listWorktreeEntries(projectId, serverId)
          entry.error = null
          return
        } catch (error) {
          lastError = error
        }
      }
      entry.error = lastError instanceof Error ? lastError : new Error(String(lastError))
    })()

    entry.loading = request.finally(() => {
      entry.fetchedAt = Date.now()
      entry.loading = null
      this.notify()
    })
    await entry.loading
  }

  /** 丢弃缓存并重拉（已经看过的项目会立刻再请求一次） */
  invalidate = (serverId: string, projectId?: string): void => {
    for (const [key, entry] of this.entries) {
      const [entryServerId, entryProjectId] = key.split('\0')
      if (entryServerId !== serverId) continue
      if (projectId && entryProjectId !== projectId) continue
      entry.fetchedAt = 0
    }
    const watched = this.watched.get(serverId)
    if (!watched) return
    const targets = projectId ? [projectId] : [...watched]
    this.ensure(serverId, targets)
  }

  /** 移除 worktree（带确认由调用方负责），成功后刷新该项目的列表 */
  remove = async (serverId: string, projectId: string, directory: string): Promise<void> => {
    await removeWorktree({ projectID: projectId, directory, force: false }, serverId)
    this.invalidate(serverId, projectId)
  }

  private attachEvents(serverId: string): void {
    if (this.unsubscribers.has(serverId)) return
    this.unsubscribers.set(
      serverId,
      subscribeToServerEvents(serverId, {
        onWorktreeUpdated: data => {
          this.invalidate(serverId, data?.projectID)
        },
        // worktree 被「认领」时目录可能从独立项目转到父项目，两边都要失效
        onWorktreeResolved: data => {
          if (data?.projectID) this.invalidate(serverId, data.projectID)
          if (data?.previous && data.previous !== data.projectID) this.invalidate(serverId, data.previous)
        },
      }),
    )
  }

  /** 测试 / 服务器移除时清空 */
  reset = (): void => {
    for (const unsubscribe of this.unsubscribers.values()) unsubscribe()
    this.unsubscribers.clear()
    this.entries.clear()
    this.watched.clear()
    this.notify()
  }
}

export const worktreeStore = new WorktreeStore()
