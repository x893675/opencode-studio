import { describe, expect, it } from 'vitest'
import type { ApiProject } from '../../api'
import type { ProjectsSnapshot } from '../../store/projectsStore'
import { resolveTabProject } from './tabProject'

function project(id: string, canonical: string, extra: Partial<ApiProject> = {}): ApiProject {
  return { id, canonical, time: { created: 0, updated: 0 }, ...extra } as ApiProject
}

function snapshot(projects: ApiProject[], aliases: Record<string, string> = {}): ProjectsSnapshot {
  return { projects, pinned: [], hidden: [], aliases, ready: true, loading: false, error: null }
}

describe('resolveTabProject', () => {
  it('按 projectID 命中并优先使用别名', () => {
    const result = resolveTabProject(
      { serverId: 'local', projectId: 'p1', directory: '/work/repo' },
      snapshot([project('p1', '/work/repo', { name: 'repo', vcs: 'git' })], {
        p1: '我的项目',
      }),
    )

    expect(result).toEqual({ name: '我的项目', isGit: true })
  })

  it('没有别名时用项目目录名', () => {
    const result = resolveTabProject(
      { serverId: 'local', projectId: 'p1', directory: '/work/repo' },
      snapshot([project('p1', '/work/repo', { vcs: 'git' })]),
    )

    expect(result).toEqual({ name: 'repo', isGit: true })
  })

  it('projectID 缺失时按目录精确匹配项目', () => {
    const result = resolveTabProject(
      { serverId: 'local', directory: '/work/repo/' },
      snapshot([project('p1', '/work/repo')]),
    )

    expect(result?.name).toBe('repo')
  })

  it('目录位于项目根之下时也算同一项目', () => {
    const result = resolveTabProject(
      { serverId: 'local', directory: '/work/repo/packages/app' },
      snapshot([project('p1', '/work/repo')]),
    )

    expect(result?.name).toBe('repo')
  })

  it('项目列表还没加载时退回目录名，保证标签仍有徽标', () => {
    const result = resolveTabProject({ serverId: 'local', directory: '/work/unknown' }, snapshot([]))

    expect(result).toEqual({ name: 'unknown', isGit: true })
  })

  it('既没有项目也没有目录时不显示徽标', () => {
    expect(resolveTabProject({ serverId: null }, snapshot([]))).toBeNull()
  })
})
