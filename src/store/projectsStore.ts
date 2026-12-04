// ============================================
// ProjectsStore — 每台服务器的项目清单 + 侧栏偏好
//
// 数据来源：`project.list({ archived: false })`（v2 实体）。
//
// 重要边界（见 docs/plans/sidebar-v3-and-sdk-244.md）：
//   - server 会在**任何**带 location 的请求上 persist 项目行（浏览目录也算），
//     所以 `project.list()` 不是「有会话的项目」；交集由 useProjects 负责。
//   - `global` 是 v1 迁移遗留桶，永不展示。
//   - 同一目录可能有多个 project id，去重由 useProjects 负责。
//
// 侧栏偏好（置顶 / 隐藏 / 别名）只存本地：服务端没有归档项目 API，
// 目录从磁盘消失时才会被 sweep 归档。
// ============================================

import { useSyncExternalStore } from 'react'
import { getProjects } from '../api/client'
import { subscribeToServerEvents } from '../api/events'
import { serverStorage } from '../utils/perServerStorage'
import { WSL_SERVER_PREFIX, serverStore } from './serverStore'
import type { ApiProject } from '../api/types'

const TTL_MS = 60_000
const RETRY_DELAYS_MS = [500, 1_500, 3_000]
const PINS_KEY = 'opencode-project-pins'
const HIDDEN_KEY = 'opencode-project-hidden'
const ALIASES_KEY = 'opencode-project-aliases'

export interface ProjectsSnapshot {
  /** 服务端项目实体（未过滤：可能含 global / 仅浏览过的目录） */
  projects: ApiProject[]
  pinned: string[]
  hidden: string[]
  aliases: Record<string, string>
  ready: boolean
  loading: boolean
  error: Error | null
}

const EMPTY: ProjectsSnapshot = Object.freeze({
  projects: [],
  pinned: [],
  hidden: [],
  aliases: {},
  ready: false,
  loading: false,
  error: null,
})

interface Entry {
  projects: ApiProject[]
  pinned: string[]
  hidden: string[]
  aliases: Record<string, string>
  ready: boolean
  loading: Promise<void> | null
  error: Error | null
  fetchedAt: number
  unsubscribe: (() => void) | null
  snapshot: ProjectsSnapshot
}

type Listener = () => void

function readList(key: string, serverId: string): string[] {
  const raw = serverStorage.getJSONFor<unknown>(key, serverId)
  return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []
}

function readAliases(serverId: string): Record<string, string> {
  const raw = serverStorage.getJSONFor<unknown>(ALIASES_KEY, serverId)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
}

class ProjectsStore {
  private entries = new Map<string, Entry>()
  private listeners = new Set<Listener>()

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify(): void {
    this.listeners.forEach(listener => listener())
  }

  getSnapshot = (serverId: string): ProjectsSnapshot => {
    return this.entries.get(serverId)?.snapshot ?? EMPTY
  }

  private ensureEntry(serverId: string): Entry {
    let entry = this.entries.get(serverId)
    if (!entry) {
      entry = {
        projects: [],
        pinned: readList(PINS_KEY, serverId),
        hidden: readList(HIDDEN_KEY, serverId),
        aliases: readAliases(serverId),
        ready: false,
        loading: null,
        error: null,
        fetchedAt: 0,
        unsubscribe: null,
        snapshot: EMPTY,
      }
      this.entries.set(serverId, entry)
    }
    return entry
  }

  private syncSnapshot(entry: Entry): void {
    entry.snapshot = {
      projects: entry.projects,
      pinned: entry.pinned,
      hidden: entry.hidden,
      aliases: entry.aliases,
      ready: entry.ready,
      loading: !!entry.loading,
      error: entry.error,
    }
  }

  /**
   * 拉取项目列表。
   *
   * TTL 内复用；并发去重；失败按退避重试（启动可能早于本地 server 就绪）。
   */
  ensure = (serverId: string, options: { force?: boolean } = {}): Promise<void> => {
    const entry = this.ensureEntry(serverId)
    const fresh = entry.ready && Date.now() - entry.fetchedAt < TTL_MS
    if (!options.force && fresh) return Promise.resolve()
    if (entry.loading) return entry.loading

    this.attachEvents(serverId, entry)

    const request = (async () => {
      let lastError: unknown
      for (const delay of [0, ...RETRY_DELAYS_MS]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay))
        try {
          const projects = await getProjects({ archived: false }, serverId)
          entry.projects = projects
          entry.error = null
          entry.ready = true
          entry.fetchedAt = Date.now()
          this.syncSnapshot(entry)
          this.notify()
          return
        } catch (error) {
          lastError = error
        }
      }
      entry.error = lastError instanceof Error ? lastError : new Error(String(lastError))
      entry.ready = true
      this.syncSnapshot(entry)
      this.notify()
    })().finally(() => {
      entry.loading = null
      this.syncSnapshot(entry)
      this.notify()
    })

    entry.loading = request
    this.syncSnapshot(entry)
    this.notify()
    return request
  }

  private attachEvents(serverId: string, entry: Entry): void {
    if (entry.unsubscribe) return
    entry.unsubscribe = subscribeToServerEvents(serverId, {
      onProjectUpdated: data => {
        const next = entry.projects.slice()
        const index = next.findIndex(project => project.id === data.id)
        if (index === -1) return
        // 只更新已知项目：新项目第一次出现在会话创建之后，交给 TTL 刷新
        next[index] = { ...next[index], ...(data as ApiProject) }
        entry.projects = next
        this.syncSnapshot(entry)
        this.notify()
      },
    })
  }

  /** 项目新增/删除路径收敛后强制刷新（打开新项目、建立会话后调用） */
  refresh = (serverId: string): Promise<void> => this.ensure(serverId, { force: true })

  togglePin = (serverId: string, projectId: string): void => {
    const entry = this.ensureEntry(serverId)
    entry.pinned = entry.pinned.includes(projectId)
      ? entry.pinned.filter(id => id !== projectId)
      : [...entry.pinned, projectId]
    serverStorage.setJSONFor(PINS_KEY, entry.pinned, serverId)
    this.syncSnapshot(entry)
    this.notify()
  }

  hide = (serverId: string, projectId: string): void => {
    const entry = this.ensureEntry(serverId)
    if (!entry.hidden.includes(projectId)) {
      entry.hidden = [...entry.hidden, projectId]
      serverStorage.setJSONFor(HIDDEN_KEY, entry.hidden, serverId)
    }
    this.syncSnapshot(entry)
    this.notify()
  }

  unhide = (serverId: string, projectId: string): void => {
    const entry = this.ensureEntry(serverId)
    entry.hidden = entry.hidden.filter(id => id !== projectId)
    serverStorage.setJSONFor(HIDDEN_KEY, entry.hidden, serverId)
    this.syncSnapshot(entry)
    this.notify()
  }

  setAlias = (serverId: string, projectId: string, alias: string | undefined): void => {
    const entry = this.ensureEntry(serverId)
    const next = { ...entry.aliases }
    if (alias && alias.trim()) next[projectId] = alias.trim()
    else delete next[projectId]
    entry.aliases = next
    serverStorage.setJSONFor(ALIASES_KEY, next, serverId)
    this.syncSnapshot(entry)
    this.notify()
  }

  /** 服务端实体更新后同步本地快照（重命名/图标） */
  patch = (serverId: string, project: ApiProject): void => {
    const entry = this.ensureEntry(serverId)
    const index = entry.projects.findIndex(item => item.id === project.id)
    if (index === -1) return
    const next = entry.projects.slice()
    next[index] = project
    entry.projects = next
    this.syncSnapshot(entry)
    this.notify()
  }

  forget = (serverId: string): void => {
    this.entries.get(serverId)?.unsubscribe?.()
    this.entries.delete(serverId)
    this.notify()
  }

  constructor() {
    serverStore.subscribe(() => {
      const current = new Set(serverStore.getServers().map(server => server.id))
      for (const serverId of [...this.entries.keys()]) {
        // WSL server 在 starting/stopped 期间会临时移出列表，稍后带同一 id 回来
        if (current.has(serverId) || serverId.startsWith(WSL_SERVER_PREFIX)) continue
        this.forget(serverId)
      }
    })
  }
}

export const projectsStore = new ProjectsStore()

const subscribeProjects = (listener: Listener): (() => void) => projectsStore.subscribe(listener)

/** React hook：某台服务器的项目快照 */
export function useProjectsSnapshot(serverId: string): ProjectsSnapshot {
  return useSyncExternalStore(
    subscribeProjects,
    () => projectsStore.getSnapshot(serverId),
    () => projectsStore.getSnapshot(serverId),
  )
}
