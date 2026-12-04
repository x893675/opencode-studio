// ============================================
// useProjects — 侧栏项目列表（自动发现）
//
// 把三份数据合起来：
//   1. projectsStore：服务端项目实体（project.list）
//   2. sessionIndexStore：服务器级根会话索引（带 projectID）
//   3. 本地工作区偏好：旧 saved-directories（迁移期间保留手动添加的项目）
//
// 规则：
//   - 只展示「有会话 / 被置顶 / 手动添加过」的项目 → 过滤掉仅浏览过的目录
//   - 排除 global 遗留桶
//   - 同路径多个 project id 合并成一行（会话一起合并）
//   - 排序：置顶在最前，其余按会话派生出的最近活跃（project.time.active 兜底）
// ============================================

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { isSameDirectory } from '../utils/directoryUtils'
import { projectDisplayName, serverProjectKey } from '../utils/projectIdentity'
import { readServerWorkspaces } from '../utils/serverWorkspaces'
import { getStorageVersion, subscribePerServerStorageVersion } from '../utils/perServerStorage'
import { projectsStore, useProjectsSnapshot } from '../store/projectsStore'
import { sessionIndexStore } from '../store/sessionIndexStore'
import { serverStore } from '../store/serverStore'
import type { ApiProject, ApiSession } from '../api'

export interface ProjectNode {
  /** `${serverId}::${projectId}`；project id 只在单台 server 内唯一 */
  key: string
  serverId: string
  /** 主 project id（同路径的其它 id 归入 samePathProjectIds） */
  id: string
  samePathProjectIds: string[]
  name: string
  directory: string
  vcs?: string
  lastActive: number
  /** 索引里已看到的根会话数（近似：索引只有首页） */
  sessionCount: number
  pinned: boolean
  sessions: ApiSession[]
}

const EMPTY_SESSIONS: ApiSession[] = []

function updatedAt(session: ApiSession): number {
  return session.time?.updated ?? session.time?.created ?? 0
}

function byUpdatedDesc(a: ApiSession, b: ApiSession): number {
  return updatedAt(b) - updatedAt(a)
}

/** 项目行的最近活跃：有会话用会话时间，否则用服务端记录的活动时间 */
function projectLastActive(project: ApiProject, sessions: ApiSession[] | undefined): number {
  if (sessions && sessions.length > 0) return updatedAt(sessions[0])
  return project.time?.active ?? project.time?.updated ?? 0
}

/**
 * 某台服务器的项目列表。
 *
 * `serverId` 省略时跟随活动服务器（单服务器模式的既有约定）。
 */
export function useProjects(serverId?: string): {
  projects: ProjectNode[]
  isLoading: boolean
  error: Error | null
} {
  const activeServerId = useSyncExternalStore(
    serverStore.subscribe.bind(serverStore),
    () => serverStore.getActiveServerId(),
    () => serverStore.getActiveServerId(),
  )
  const targetServerId = serverId ?? activeServerId

  const snapshot = useProjectsSnapshot(targetServerId)
  const index = useSyncExternalStore(
    sessionIndexStore.subscribe,
    () => sessionIndexStore.getSnapshot(targetServerId),
    () => sessionIndexStore.getSnapshot(targetServerId),
  )
  const storageVersion = useSyncExternalStore(subscribePerServerStorageVersion, getStorageVersion, getStorageVersion)

  useEffect(() => {
    void projectsStore.ensure(targetServerId)
    void sessionIndexStore.ensure(targetServerId)
  }, [targetServerId])

  return useMemo(() => {
    // 旧的手动工作区列表：升级后降级为「保留展示」，不再决定目录结构
    // （storageVersion 变化时重读，添加/移除项目能立刻反映）
    void storageVersion
    const legacyDirectories = readServerWorkspaces(targetServerId)

    const sessionsByProject = new Map<string, ApiSession[]>()
    for (const session of index.sessions) {
      if (!session.projectID) continue
      const list = sessionsByProject.get(session.projectID) ?? []
      list.push(session)
      sessionsByProject.set(session.projectID, list)
    }
    for (const list of sessionsByProject.values()) list.sort(byUpdatedDesc)

    const visible: ApiProject[] = []
    for (const project of snapshot.projects) {
      if (project.id === 'global' || !project.canonical) continue
      if (snapshot.hidden.includes(project.id)) continue

      const hasSessions = sessionsByProject.has(project.id)
      const isPinned = snapshot.pinned.includes(project.id)
      const isLegacyWorkspace = legacyDirectories.some(directory => isSameDirectory(directory, project.canonical))
      if (!hasSessions && !isPinned && !isLegacyWorkspace) continue
      visible.push(project)
    }

    // 最近活跃优先，便于下面的路径去重保留「新身份」
    visible.sort(
      (a, b) => projectLastActive(b, sessionsByProject.get(b.id)) - projectLastActive(a, sessionsByProject.get(a.id)),
    )

    const nodes: ProjectNode[] = []
    for (const project of visible) {
      const samePath = visible.filter(item => isSameDirectory(item.canonical, project.canonical))
      if (nodes.some(node => isSameDirectory(node.directory, project.canonical))) continue

      const sessions = samePath.flatMap(item => sessionsByProject.get(item.id) ?? EMPTY_SESSIONS).sort(byUpdatedDesc)

      nodes.push({
        key: serverProjectKey(targetServerId, project.id),
        serverId: targetServerId,
        id: project.id,
        samePathProjectIds: samePath.map(item => item.id),
        name: snapshot.aliases[project.id]?.trim() || projectDisplayName(project),
        directory: project.canonical,
        vcs: project.vcs,
        lastActive: projectLastActive(project, sessions),
        sessionCount: sessions.length,
        pinned: snapshot.pinned.includes(project.id),
        sessions,
      })
    }

    // 置顶按用户操作顺序，其余按最近活跃
    const pinnedOrder = new Map(snapshot.pinned.map((id, index) => [id, index]))
    nodes.sort((a, b) => {
      const pinDiff = Number(b.pinned) - Number(a.pinned) || (pinnedOrder.get(a.id) ?? 0) - (pinnedOrder.get(b.id) ?? 0)
      if (pinDiff !== 0) return pinDiff
      return b.lastActive - a.lastActive
    })

    return {
      projects: nodes,
      isLoading: !snapshot.ready && !snapshot.error,
      error: snapshot.error,
    }
  }, [snapshot, index.sessions, storageVersion, targetServerId])
}
