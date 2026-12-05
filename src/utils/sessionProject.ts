// ============================================
// sessionProject — 会话 / 目录所属项目（标签铁律用）
//
// 项目身份只认服务端 projectID；目录匹配只在解析空白标签上下文时兜底。
// ============================================

import { projectsStore } from '../store/projectsStore'
import { sessionIndexStore } from '../store/sessionIndexStore'
import { sessionInfoCache } from '../store/sessionInfoCache'
import { isSameDirectory } from './directoryUtils'
import { projectContainsDirectory } from './projectIdentity'

/** 会话所属项目：会话索引（持久、最新）优先，其次列表到会话页的交接缓存 */
export function resolveSessionProjectId(serverId: string, sessionId: string): string | undefined {
  const indexed = sessionIndexStore.getSnapshot(serverId).sessions.find(session => session.id === sessionId)?.projectID
  if (indexed) return indexed
  return sessionInfoCache.get(serverId, sessionId)?.projectID
}

/** 会话目录：优先索引进来的 SessionInfo，其次列表交接缓存 */
export function resolveSessionDirectory(serverId: string, sessionId: string): string | undefined {
  const indexed = sessionIndexStore.getSnapshot(serverId).sessions.find(session => session.id === sessionId)
  if (indexed?.location?.directory) return indexed.location.directory
  return sessionInfoCache.get(serverId, sessionId)?.location?.directory
}

/** 目录所属项目：精确匹配优先，其次取最深的包含该目录的项目根 */
export function resolveProjectIdForDirectory(serverId: string, directory?: string): string | undefined {
  if (!directory) return undefined
  const projects = projectsStore.getSnapshot(serverId).projects
  const exact = projects.find(project => isSameDirectory(project.canonical, directory))
  if (exact) return exact.id

  let best: { id: string; length: number } | undefined
  for (const project of projects) {
    if (!projectContainsDirectory(project.canonical, directory)) continue
    const length = project.canonical.length
    if (!best || length > best.length) best = { id: project.id, length }
  }
  return best?.id
}
