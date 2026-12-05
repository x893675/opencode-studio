// ============================================
// useCurrentProject — 当前目录属于哪个项目
//
// 两种命中方式必须都走：
//   1. 目录在项目根之下（含相等）→ 取最深的项目根，避免 home / ~/work
//      这类上层目录抢走高亮；
//   2. 目录是某个 worktree → worktree 通常在项目根之外
//     （`~/.local/share/opencode/worktree/…`），只能靠 `worktree.list`
//      的目录精确相等来认领。
//
// 第 2 条是为了修「在 worktree 里开会话后，侧栏不高亮、7 天窗口也不豁免」。
// ============================================

import { useMemo } from 'react'
import { isSameDirectory } from '../utils/directoryUtils'
import { projectContainsDirectory, projectPathKey } from '../utils/projectIdentity'
import { useProjectWorktrees } from './useProjectWorktrees'
import type { ProjectNode } from './useProjects'

export function useCurrentProject(
  serverId: string,
  projects: ProjectNode[],
  currentDirectory?: string,
): ProjectNode | undefined {
  const projectIds = useMemo(() => {
    const ids = new Set<string>()
    for (const node of projects) for (const id of node.samePathProjectIds) ids.add(id)
    return [...ids]
  }, [projects])

  const worktreesByProject = useProjectWorktrees(serverId, projectIds)

  return useMemo(() => {
    if (!currentDirectory) return undefined

    let best: ProjectNode | undefined
    let bestLength = -1
    for (const node of projects) {
      const inProject = projectContainsDirectory(node.directory, currentDirectory)
      const inWorktree =
        !inProject &&
        node.samePathProjectIds.some(id =>
          (worktreesByProject[id] ?? []).some(entry => isSameDirectory(entry.directory, currentDirectory)),
        )
      if (!inProject && !inWorktree) continue

      const length = projectPathKey(node.directory).length
      if (length > bestLength) {
        best = node
        bestLength = length
      }
    }
    return best
  }, [currentDirectory, projects, worktreesByProject])
}
