// ============================================
// useProjectWorktrees — 批量读取若干项目的 worktree 目录
//
// 数据来自 worktreeStore（按项目缓存 + 事件失效），这里只负责
// 建立订阅、在项目集合变化时触发加载。
//
// 返回「projectId → 原始列表」：调用方往往需要把同路径的多个
// project id 合起来看（`ProjectNode.samePathProjectIds`）。
// ============================================

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { worktreeStore } from '../store/worktreeStore'
import type { WorktreeDirectory } from '../types/api/worktree'

const EMPTY: Record<string, WorktreeDirectory[]> = Object.freeze({})

export function useProjectWorktrees(
  serverId: string,
  projectIds: readonly string[],
): Record<string, WorktreeDirectory[]> {
  const version = useSyncExternalStore(worktreeStore.subscribe, worktreeStore.getVersion, worktreeStore.getVersion)
  const key = projectIds.join('\0')

  useEffect(() => {
    if (projectIds.length > 0) worktreeStore.ensure(serverId, projectIds)
    // projectIds 每次渲染都是新数组，按内容比较
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverId, key])

  return useMemo(() => {
    void version
    if (projectIds.length === 0) return EMPTY
    const result: Record<string, WorktreeDirectory[]> = {}
    for (const projectId of projectIds) result[projectId] = worktreeStore.get(serverId, projectId)
    return result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, serverId, version])
}
