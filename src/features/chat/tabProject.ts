// ============================================
// tabProject — 标签所属项目的展示信息
//
// 标签铁律保证一个标签只属于一个项目，所以标题栏只需要一个徽标：
//   projectID 命中 → 目录精确匹配 → 目录位于项目根之下 → 目录名兜底
// ============================================

import type { ProjectsSnapshot } from '../../store/projectsStore'
import type { TabContext } from '../../store/sessionTabsStore'
import { getDirectoryName, isSameDirectory } from '../../utils/directoryUtils'
import { projectContainsDirectory, projectDisplayName } from '../../utils/projectIdentity'

export interface TabProject {
  name: string
  isGit: boolean
}

export function resolveTabProject(context: TabContext, snapshot: ProjectsSnapshot): TabProject | null {
  const directory = context.directory
  const project =
    (context.projectId ? snapshot.projects.find(item => item.id === context.projectId) : undefined) ??
    (directory
      ? (snapshot.projects.find(item => isSameDirectory(item.canonical, directory)) ??
        snapshot.projects.find(item => projectContainsDirectory(item.canonical, directory)))
      : undefined)

  if (project) {
    return {
      name: snapshot.aliases[project.id]?.trim() || projectDisplayName(project),
      isGit: project.vcs === 'git',
    }
  }

  // 项目列表还没加载（深链 / 刷新恢复）时，至少用目录名和项目同款字母徽标
  const fallback = getDirectoryName(context.directory)
  return fallback ? { name: fallback, isGit: true } : null
}
