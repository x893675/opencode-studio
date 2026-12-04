// ============================================
// Project Identity — 项目身份与显示名
//
// v2 的 Project 是实体（id/canonical/name/vcs），不是目录字符串：
//   - git 仓库的 id 由 remote / 根 commit 推导，clone 与 worktree 共用
//   - 同一目录可能先后对应多个 id（先普通目录、后识别为 git）
//   - `global` 是 v1 迁移遗留桶，不作为用户可见项目
// ============================================

import type { ApiProject } from '../api'
import { getDirectoryName, isSameDirectory, normalizeToForwardSlash } from './directoryUtils'

/** 遗留桶 id：v1 把所有未识别目录的会话挂在它下面 */
export const GLOBAL_PROJECT_ID = 'global'

/** 会话 / 视图里的项目键：project id 只在单台 server 内唯一 */
export function serverProjectKey(serverId: string, projectId: string): string {
  return `${serverId}::${projectId}`
}

/** 路径比较键（只做字符串归一，平台差异交给 isSameDirectory） */
export function projectPathKey(directory: string | undefined | null): string {
  return normalizeToForwardSlash(directory).replace(/\/+$/, '') || '/'
}

/** 项目显示名：自定义 name → 目录 basename → 完整路径 */
export function projectDisplayName(project: { name?: string; canonical: string }): string {
  const name = project.name?.trim()
  if (name) return name
  return getDirectoryName(project.canonical) || project.canonical
}

/** 是否用户可见项目（排除遗留桶与空 canonical） */
export function isVisibleProject(project: Pick<ApiProject, 'id' | 'canonical'>): boolean {
  return project.id !== GLOBAL_PROJECT_ID && !!project.canonical
}

/**
 * 同路径去重。
 *
 * 一个目录可能先被解析成「非 git 项目」（目录 hash id），后来 `.git`/remote
 * 出现又解析成 git 项目；两张表里都存在。列表只保留「最近活跃」的那条，
 * 否则侧栏会出现两个同名项目。输入顺序即优先级（调用方先排序）。
 */
export function dedupeProjectsByPath<T extends Pick<ApiProject, 'canonical'>>(projects: T[]): T[] {
  const kept: T[] = []
  for (const project of projects) {
    if (kept.some(item => isSameDirectory(item.canonical, project.canonical))) continue
    kept.push(project)
  }
  return kept
}

/** 目录是否位于项目根之下（含项目根本身） */
export function projectContainsDirectory(root: string, directory: string | undefined | null): boolean {
  if (!directory) return false
  const base = projectPathKey(root)
  const target = projectPathKey(directory)
  return target === base || target.startsWith(`${base}/`)
}
