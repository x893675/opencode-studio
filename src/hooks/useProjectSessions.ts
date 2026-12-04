// ============================================
// useProjectSessions — 单个项目下的根会话
//
// 数据 = sessionIndexStore（实时、增量）+ 展开时的一次 `session.list({ project })`。
//
// 为什么要额外请求：索引只有服务器级首页（默认 200 条），老项目可能一条都
// 挤不进去；展开即按 project 精确拉第一页，之后用 cursor 续页。索引里的
// 新会话会自动合并进来（SSE 增量），不会因为翻过页就看不到新消息。
//
// 一个目录可能对应多个 project id（git 身份 vs 路径哈希身份），此时每个 id
// 各自分页、结果合并去重，否则迁移前的旧会话只会碰巧出现在索引首页里。
// ============================================

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { listSessionsPage, type ApiSession } from '../api'
import { sessionIndexStore } from '../store/sessionIndexStore'

const DEFAULT_PAGE_SIZE = 20

function updatedAt(session: ApiSession): number {
  return session.time?.updated ?? session.time?.created ?? 0
}

interface UseProjectSessionsOptions {
  serverId: string
  /** 同一路径下可能对应多个 project id：一起取，避免漏掉迁移前的会话 */
  projectIds: string[]
  enabled: boolean
  pageSize?: number
}

interface State {
  key: string
  /** 已拉到的会话（合并所有 project id） */
  fetched: ApiSession[]
  /** projectId → 下一页 cursor；未出现 = 还没拉，null = 没有更多 */
  cursors: Record<string, string | null>
  /** 首屏是否已请求过（区分「还没拉」与「拉完是空」） */
  primed: boolean
  loading: boolean
  error: Error | null
}

const EMPTY: ApiSession[] = []

function emptyState(key: string): State {
  return { key, fetched: [], cursors: {}, primed: false, loading: false, error: null }
}

export function useProjectSessions({
  serverId,
  projectIds,
  enabled,
  pageSize = DEFAULT_PAGE_SIZE,
}: UseProjectSessionsOptions) {
  const targetKey = `${serverId}\0${[...projectIds].sort().join(',')}`
  const [state, setState] = useState<State>(() => emptyState(targetKey))
  const [isLoadingMore, setIsLoadingMore] = useState(false)

  // 切项目时丢弃上一页，避免把 A 项目的会话闪到 B 项目下
  useEffect(() => {
    if (state.key === targetKey) return
    setState(emptyState(targetKey))
  }, [state.key, targetKey])

  /** 拉一页：每个目标各请求一次（首屏是「每个 project id 第一页」，续页只有一个） */
  const pull = useCallback(
    async (targets: Array<{ projectId: string; cursor?: string }>) => {
      if (targets.length === 0) return
      const isInitial = targets.every(target => target.cursor === undefined)
      setState(prev => ({ ...prev, key: targetKey, loading: true, error: null }))
      try {
        const results = await Promise.all(
          targets.map(async target => {
            const page = await listSessionsPage(
              {
                project: target.projectId,
                parentID: null,
                limit: pageSize,
                ...(target.cursor ? { cursor: target.cursor } : {}),
              },
              serverId,
            )
            return { projectId: target.projectId, page }
          }),
        )
        setState(prev => {
          if (prev.key !== targetKey) return prev
          const byId = new Map<string, ApiSession>()
          // 首屏替换，续页在已有结果上追加
          if (!isInitial) for (const session of prev.fetched) byId.set(session.id, session)
          const cursors = { ...prev.cursors }
          for (const { projectId, page } of results) {
            for (const session of page.data) byId.set(session.id, session)
            cursors[projectId] = page.next ?? null
          }
          return { key: targetKey, fetched: [...byId.values()], cursors, primed: true, loading: false, error: null }
        })
      } catch (error) {
        setState(prev => {
          if (prev.key !== targetKey) return prev
          return {
            ...prev,
            key: targetKey,
            loading: false,
            error: error instanceof Error ? error : new Error(String(error)),
          }
        })
      }
    },
    [pageSize, serverId, targetKey],
  )

  const firstProjectId = projectIds[0]

  useEffect(() => {
    if (!enabled) return
    if (state.key !== targetKey) return
    if (state.primed || state.loading) return
    // 每个 project id 各拉第一页；只有结果都为空时才会再来一次（primed 挡住重试风暴）
    void pull(projectIds.map(projectId => ({ projectId })))
  }, [enabled, projectIds, pull, state.key, state.primed, state.loading, targetKey])

  const index = useSyncExternalStore(
    sessionIndexStore.subscribe,
    () => sessionIndexStore.getSnapshot(serverId),
    () => sessionIndexStore.getSnapshot(serverId),
  )

  const sessions = useMemo(() => {
    const ids = new Set(projectIds)
    const byId = new Map<string, ApiSession>()
    for (const session of state.fetched) byId.set(session.id, session)
    for (const session of index.sessions) {
      if (!session.projectID || !ids.has(session.projectID)) continue
      const existing = byId.get(session.id)
      if (!existing || updatedAt(session) >= updatedAt(existing)) byId.set(session.id, session)
    }
    return [...byId.values()].sort((a, b) => updatedAt(b) - updatedAt(a))
  }, [index.sessions, projectIds, state.fetched])

  const hasMore = !!firstProjectId && projectIds.some(projectId => state.cursors[projectId])

  const loadMore = useCallback(async () => {
    if (isLoadingMore) return
    const targets = projectIds.flatMap(projectId => {
      const cursor = state.cursors[projectId]
      return cursor ? [{ projectId, cursor }] : []
    })
    if (targets.length === 0) return
    setIsLoadingMore(true)
    try {
      await pull(targets)
    } finally {
      setIsLoadingMore(false)
    }
  }, [isLoadingMore, projectIds, pull, state.cursors])

  const isLoading = enabled && state.key === targetKey && state.loading && sessions.length === 0

  return {
    sessions: enabled ? sessions : EMPTY,
    isLoading,
    isLoadingMore,
    hasMore,
    loadMore,
    error: state.error,
  }
}
