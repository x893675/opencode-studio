// ============================================
// worktreeGroups — 项目下按 worktree 给会话分组
//
// v2 里 worktree 目录通常在项目根之外（`~/.local/share/opencode/worktree/<hash>/<name>`
// 或外部工具自己的 review-worktrees），所以归属只能靠「目录精确相等」，
// 不能用项目根做前缀匹配；而会话目录落在 worktree 的子目录时仍算项目根。
//
// `worktree.list({ projectID })` 的第一条是项目根自己，这里统一筛掉，
// 否则界面会多出一层「主检出 → 主检出」。
// ============================================

import type { ApiSession } from '../api'
import { isSameDirectory, normalizeToForwardSlash } from './directoryUtils'
import { sessionDirectory } from '../types/api/session'

export interface WorktreeDirectoryLike {
  directory: string
  strategy?: string | null
}

export interface WorktreeSummary {
  /** 原始目录（展示 / 打开用） */
  directory: string
  /** 侧栏显示名 */
  label: string
  strategy?: string | null
}

export interface WorktreeSessionGroup {
  directory: string
  label: string
  isRoot: boolean
  sessions: ApiSession[]
}

/** 这些目录名太泛，单看它们分不清是哪个 worktree */
const GENERIC_SEGMENTS = new Set(['tree', 'repo', 'workspace', 'checkout', 'worktree', 'src'])

/** 侧栏一行放得下的长度；超出用前缀 + 省略号，完整路径仍走 title */
const MAX_LABEL_LENGTH = 16

function shorten(segment: string): string {
  if (segment.length <= MAX_LABEL_LENGTH) return segment
  return `${segment.slice(0, MAX_LABEL_LENGTH - 1)}…`
}

/** 稳定短 hash：目录没有可读名字时的兜底（同一路径恒定） */
function shortHash(input: string): string {
  let hash = 5381
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0
  }
  return hash.toString(36).padStart(6, '0').slice(-6)
}

/**
 * worktree 的显示名。
 *
 * 规则的出发点是「一屏多个 worktree 时要能区分」：
 *   - `…/2cfc18/tidy-cabin` → `tidy-cabin`
 *   - `…/review-worktrees/lr-8df3039d…/tree` → `lr-8df3039d…`（父级才是可读的）
 *   - 都没有可读名 → `<strategy>-<hash>`，保证不出现一排同名 `tree`
 */
export function worktreeLabel(directory: string, strategy?: string | null): string {
  const segments = normalizeToForwardSlash(directory).split('/').filter(Boolean)
  const base = segments[segments.length - 1] ?? ''
  if (base && !GENERIC_SEGMENTS.has(base.toLowerCase())) return shorten(base)

  const parent = segments[segments.length - 2] ?? ''
  if (parent && !GENERIC_SEGMENTS.has(parent.toLowerCase())) return shorten(parent)

  return `${strategy || 'wt'}-${shortHash(normalizeToForwardSlash(directory))}`
}

/**
 * 把 `worktree.list` 的原始返回整理成侧栏可用的列表：
 * 去掉项目根本身、按目录去重、生成显示名。保持服务端返回顺序。
 */
export function summarizeWorktrees(
  entries: readonly WorktreeDirectoryLike[],
  rootDirectory: string,
): WorktreeSummary[] {
  const seen: string[] = []
  const result: WorktreeSummary[] = []
  for (const entry of entries) {
    const directory = normalizeToForwardSlash(entry.directory)
    if (!directory) continue
    if (isSameDirectory(directory, rootDirectory)) continue
    if (seen.some(item => isSameDirectory(item, directory))) continue
    seen.push(directory)
    result.push({ directory, label: worktreeLabel(directory, entry.strategy), strategy: entry.strategy ?? null })
  }
  return result
}

function updatedAt(session: ApiSession): number {
  return session.time?.updated ?? session.time?.created ?? 0
}

/**
 * 按目录把会话分到「主检出」与各 worktree。
 *
 * 返回顺序固定为：主检出 → 有会话的 worktree（最近活跃倒序）→ 无会话的 worktree
 * （保持输入顺序）。`sessions` 本身已按更新时间倒序，组内顺序原样保留。
 */
export function groupSessionsByWorktree(
  sessions: readonly ApiSession[],
  worktrees: readonly WorktreeSummary[],
  rootDirectory: string,
): WorktreeSessionGroup[] {
  const root: WorktreeSessionGroup = {
    directory: rootDirectory,
    label: '',
    isRoot: true,
    sessions: [],
  }
  const groups: WorktreeSessionGroup[] = worktrees.map(worktree => ({
    directory: worktree.directory,
    label: worktree.label,
    isRoot: false,
    sessions: [],
  }))

  for (const session of sessions) {
    const directory = sessionDirectory(session)
    const owner = directory ? groups.find(group => isSameDirectory(group.directory, directory)) : undefined
    ;(owner ?? root).sessions.push(session)
  }

  const withSessions = groups
    .filter(group => group.sessions.length > 0)
    .sort((a, b) => updatedAt(b.sessions[0]) - updatedAt(a.sessions[0]))
  const empty = groups.filter(group => group.sessions.length === 0)

  return [root, ...withSessions, ...empty]
}
