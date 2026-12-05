import { describe, expect, it } from 'vitest'
import type { ApiSession } from '../api'
import { groupSessionsByWorktree, summarizeWorktrees, worktreeLabel } from './worktreeGroups'

function session(id: string, directory: string, updated: number): ApiSession {
  return {
    id,
    projectID: 'p1',
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: updated, updated },
    location: { directory },
  } as ApiSession
}

describe('worktreeLabel', () => {
  it('普通 worktree 用目录名', () => {
    expect(worktreeLabel('/Users/x/.local/share/opencode/worktree/2cfc18/tidy-cabin')).toBe('tidy-cabin')
  })

  it('目录名是 tree / repo 这类通用名时退回上一级', () => {
    expect(worktreeLabel('/w/review-worktrees/lr-8df3039d7c8a1263bee973c06d4582c9/tree')).toBe('lr-8df3039d7c8a…')
    expect(worktreeLabel('/w/review-worktrees/fix-123/repo')).toBe('fix-123')
  })

  it('通用名过长时截断，保留可读前缀', () => {
    expect(worktreeLabel('/a/b/c/very-long-checkout-name-here/tree')).toBe('very-long-check…')
  })

  it('没有可用目录名时用 strategy + 稳定短 hash', () => {
    const a = worktreeLabel('/tree', 'git')
    const b = worktreeLabel('/tree', 'git')
    expect(a).toMatch(/^git-[a-z0-9]{6}$/)
    expect(a).toBe(b)
    expect(worktreeLabel('/tree')).toMatch(/^wt-[a-z0-9]{6}$/)
  })

  it('Windows 反斜杠与尾斜杠不影响结果', () => {
    expect(worktreeLabel('C:\\Users\\x\\worktree\\my-feature\\')).toBe('my-feature')
  })
})

describe('summarizeWorktrees', () => {
  it('筛掉项目根、按目录去重，保留返回顺序', () => {
    const list = summarizeWorktrees(
      [
        { directory: '/w/project' },
        { directory: '/w/worktree/a', strategy: 'git' },
        { directory: '/w/project/' },
        { directory: '/w/worktree/a/' },
        { directory: '/w/worktree/b' },
      ],
      '/w/project',
    )
    expect(list.map(item => item.directory)).toEqual(['/w/worktree/a', '/w/worktree/b'])
    expect(list.map(item => item.label)).toEqual(['a', 'b'])
  })

  it('项目根比较忽略大小写与斜杠差异', () => {
    expect(summarizeWorktrees([{ directory: 'C:\\W\\Project\\' }], 'c:/w/project')).toEqual([])
  })

  it('空列表返回空', () => {
    expect(summarizeWorktrees([], '/w/project')).toEqual([])
  })
})

describe('groupSessionsByWorktree', () => {
  const worktrees = summarizeWorktrees(
    [{ directory: '/w/worktree/a' }, { directory: '/w/worktree/b' }, { directory: '/w/worktree/empty' }],
    '/w/project',
  )

  it('主检出始终在第一组，会话按目录精确归属', () => {
    const groups = groupSessionsByWorktree(
      [
        session('root-1', '/w/project', 5),
        session('a-1', '/w/worktree/a', 9),
        session('root-2', '/w/project/src/deep', 1),
      ],
      worktrees,
      '/w/project',
    )

    expect(groups[0]).toMatchObject({ isRoot: true, directory: '/w/project' })
    expect(groups[0].sessions.map(item => item.id)).toEqual(['root-1', 'root-2'])
    expect(groups.find(group => group.directory === '/w/worktree/a')?.sessions.map(item => item.id)).toEqual(['a-1'])
  })

  it('会话目录是 worktree 的子目录时不归入该 worktree（只做精确匹配）', () => {
    const groups = groupSessionsByWorktree([session('nested', '/w/worktree/a/packages/x', 1)], worktrees, '/w/project')
    expect(groups[0].sessions.map(item => item.id)).toEqual(['nested'])
    expect(groups.find(group => group.directory === '/w/worktree/a')?.sessions).toEqual([])
  })

  it('有会话的 worktree 按最近活跃倒序，空的排在后面并保持输入顺序', () => {
    const groups = groupSessionsByWorktree(
      [session('a-old', '/w/worktree/a', 10), session('b-new', '/w/worktree/b', 20)],
      worktrees,
      '/w/project',
    )
    expect(groups.slice(1).map(group => group.directory)).toEqual([
      '/w/worktree/b',
      '/w/worktree/a',
      '/w/worktree/empty',
    ])
  })

  it('没有会话时也返回主检出差集', () => {
    const groups = groupSessionsByWorktree([], worktrees, '/w/project')
    expect(groups).toHaveLength(4)
    expect(groups.every(group => group.sessions.length === 0)).toBe(true)
  })

  it('大小写与尾斜杠差异仍能匹配', () => {
    const groups = groupSessionsByWorktree(
      [session('a', 'C:\\W\\Worktree\\A\\', 1)],
      summarizeWorktrees([{ directory: 'c:/w/worktree/a' }], 'c:/w/project'),
      'c:/w/project',
    )
    expect(groups[1].sessions.map(item => item.id)).toEqual(['a'])
  })
})
