import { describe, expect, it } from 'vitest'
import {
  dedupeProjectsByPath,
  projectContainsDirectory,
  projectDisplayName,
  projectPathKey,
  serverProjectKey,
} from './projectIdentity'

describe('projectIdentity', () => {
  it('显示名优先用自定义 name，其次目录名', () => {
    expect(projectDisplayName({ name: ' Studio ', canonical: '/w/opencode-studio' })).toBe('Studio')
    expect(projectDisplayName({ canonical: '/w/opencode-studio' })).toBe('opencode-studio')
    expect(projectDisplayName({ canonical: '/w/opencode-studio/' })).toBe('opencode-studio')
  })

  it('serverProjectKey 带上服务器前缀（project id 只在单机唯一）', () => {
    expect(serverProjectKey('wsl:Ubuntu', 'abc')).toBe('wsl:Ubuntu::abc')
  })

  it('pathKey 归一化分隔符与尾斜杠', () => {
    expect(projectPathKey('/w/proj/')).toBe('/w/proj')
    expect(projectPathKey('C:\\w\\proj\\')).toBe('C:/w/proj')
    expect(projectPathKey('')).toBe('/')
  })

  it('projectContainsDirectory 认项目根与子目录，不认同级前缀', () => {
    expect(projectContainsDirectory('/w/proj', '/w/proj')).toBe(true)
    expect(projectContainsDirectory('/w/proj/', '/w/proj/src')).toBe(true)
    expect(projectContainsDirectory('/w/proj', '/w/project-x')).toBe(false)
    expect(projectContainsDirectory('/w/proj', undefined)).toBe(false)
  })

  it('同路径项目只保留第一条（调用方先按活跃排序）', () => {
    const input = [
      { id: 'git-id', canonical: '/w/proj', active: 10 },
      { id: 'hash-id', canonical: '/w/proj/', active: 1 },
      { id: 'other', canonical: '/w/other', active: 5 },
    ]
    expect(dedupeProjectsByPath(input).map(project => project.id)).toEqual(['git-id', 'other'])
  })
})
