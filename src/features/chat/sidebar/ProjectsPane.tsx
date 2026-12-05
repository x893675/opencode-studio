// ============================================
// ProjectsPane — 侧栏「项目 / 全部会话」列表
//
// 结构：服务器（仅多服务器）→ 项目 → 会话
//
// 与旧文件夹模式的区别：
//   - 项目是 v2 实体（projectID），不是目录字符串；同路径多个 id 合并
//   - 只显示「有会话 / 置顶 / 手动添加过」的项目（浏览过的目录不出现）
//   - 新建会话入口挂在项目行上，目标目录/服务器显式确定
//   - 跨项目列表（全部会话）必须带项目标识
// ============================================

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { DropdownMenu } from '../../../components/ui/DropdownMenu'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  FolderIcon,
  FolderOpenIcon,
  GitBranchIcon,
  GitWorktreeIcon,
  PinIcon,
  PlusIcon,
  SpinnerIcon,
  TrashIcon,
} from '../../../components/Icons'
import { SessionListItem } from '../../sessions'
import { SessionChildrenSlot } from './SessionChildrenSlot'
import { SessionShellsSlot } from './SessionShellsSlot'
import { getSelectionRoundClass } from '../../sessions/selectionRound'
import { useProjects, type ProjectNode } from '../../../hooks/useProjects'
import { useProjectWorktrees } from '../../../hooks/useProjectWorktrees'
import { useCurrentProject } from '../../../hooks/useCurrentProject'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { sessionIndexStore } from '../../../store/sessionIndexStore'
import { useProjectSessions } from '../../../hooks/useProjectSessions'
import { useVcsInfo } from '../../../hooks/useVcsInfo'
import { useInputCapabilities } from '../../../hooks/useInputCapabilities'
import { useLayoutStore } from '../../../store'
import { useBusySessions } from '../../../store/activeSessionStore'
import { useNotifications } from '../../../store/notificationStore'
import { projectsStore } from '../../../store/projectsStore'
import { worktreeStore } from '../../../store/worktreeStore'
import { pinnedSessionsStore, type PinnedSessionEntry } from '../../../store/pinnedSessionsStore'
import { updateProject, type ApiSession } from '../../../api'
import { projectContainsDirectory } from '../../../utils/projectIdentity'
import {
  groupSessionsByWorktree,
  summarizeWorktrees,
  worktreeLabel,
  type WorktreeSessionGroup,
} from '../../../utils/worktreeGroups'
import { sessionDirectory } from '../../../types/api/session'
import { copyTextToClipboard, isSameDirectory, uiErrorHandler } from '../../../utils'
import { isTauri } from '../../../utils/tauri'
import { isWithinRecentWindow, recentCutoff } from '../../../utils/recentWindow'
import { relativeTime } from '../../../utils/relativeTime'
import { splitSessionKey } from '../../../utils/sessionKey'
import { useServerStore } from '../../../hooks/useServerStore'
import { serverStore } from '../../../store/serverStore'
import { isWslServerId } from '../../wsl/settings-model'

interface SessionHandlers {
  onSelectSession: (session: ApiSession & { serverId?: string }) => void
  onRenameSession: (session: ApiSession, newTitle: string) => Promise<void> | void
  onDeleteSession: (session: ApiSession) => Promise<void> | void
  expandedChildSessionIds?: Set<string>
  inlineChildSessions?: Map<string, ApiSession[]>
  onSelectChildSession?: (session: ApiSession) => void
}

interface EditModeProps {
  isEditMode?: boolean
  selectedSessionIds?: Set<string>
  selectedProjectIds?: Set<string>
  onToggleSessionSelection?: (sessionId: string, options?: { shiftKey?: boolean }) => void
  onToggleProjectSelection?: (projectId: string, options?: { shiftKey?: boolean }) => void
}

export interface ProjectsPaneProps extends SessionHandlers, EditModeProps {
  serverIds: string[]
  multiServer: boolean
  selectedSessionId: string | null
  currentDirectory?: string
  focusedServerId?: string
  onSelectProject: (node: ProjectNode) => void
  /** `directory` 用于在某个 worktree 下新建会话（缺省是项目根） */
  onNewSessionInProject: (node: ProjectNode, directory?: string) => void
  onOpenProjectDialog: () => void
  pinnedSessions?: ApiSession[]
  unavailablePinnedEntries?: PinnedSessionEntry[]
  mode: 'projects' | 'all'
}

// ---------- 小工具 ----------

function MoreDotsIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="19" cy="12" r="1.7" />
    </svg>
  )
}

const DAY_MS = 24 * 60 * 60 * 1000

function sessionKeyFor(serverId: string, sessionId: string): string {
  return `${serverId}::${sessionId}`
}

function sessionUpdatedAt(session: ApiSession): number {
  return session.time?.updated ?? session.time?.created ?? 0
}

/** 项目行的状态点：优先待确认，其次运行中，最后未读完成 */
function useProjectStatus(node: ProjectNode) {
  const busySessions = useBusySessions()
  const notifications = useNotifications()

  return useMemo(() => {
    if (node.sessions.length === 0) return null
    const ids = new Set(node.sessions.map(session => session.id))
    const entries = busySessions.filter(entry => ids.has(splitSessionKey(entry.sessionId).sessionId))

    let waiting = false
    let running = false
    for (const entry of entries) {
      if (entry.pendingAction?.type === 'permission' || entry.pendingAction?.type === 'question') waiting = true
      else running = true
    }
    if (waiting) return { className: 'bg-warning-100', pulse: false }
    if (running) return { className: 'bg-success-100', pulse: true }

    const unread = notifications.some(
      entry => !entry.read && entry.type === 'completed' && ids.has(splitSessionKey(entry.sessionId).sessionId),
    )
    if (unread) return { className: 'bg-accent-main-100', pulse: false }
    return null
  }, [busySessions, node.sessions, notifications])
}

// ---------- 项目行 ----------

interface ProjectRowProps {
  node: ProjectNode
  isExpanded: boolean
  isCurrent: boolean
  isChecked: boolean
  isEditMode?: boolean
  onSelect: () => void
  onToggleExpanded: () => void
  onNewSession: () => void
  onRenameProject: (name: string) => void
  onHide: () => void
  onToggleProjectSelection?: (options?: { shiftKey?: boolean }) => void
}

function ProjectRow({
  node,
  isExpanded,
  isCurrent,
  isChecked,
  isEditMode = false,
  onSelect,
  onToggleExpanded,
  onNewSession,
  onRenameProject,
  onHide,
  onToggleProjectSelection,
}: ProjectRowProps) {
  const { t, i18n } = useTranslation(['chat', 'common'])
  const menuRef = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [draftName, setDraftName] = useState(node.name)
  const [confirmHide, setConfirmHide] = useState(false)
  const { vcsInfo } = useVcsInfo(isExpanded || isCurrent ? node.directory : undefined, node.serverId)
  const branch = vcsInfo?.branch?.current
  const status = useProjectStatus(node)
  const initial =
    node.name
      .replace(/^[.-]+/, '')
      .slice(0, 1)
      .toUpperCase() || '·'

  const commitRename = useCallback(() => {
    const next = draftName.trim()
    setRenaming(false)
    if (!next || next === node.name) return
    onRenameProject(next)
  }, [draftName, node.name, onRenameProject])

  return (
    <div className="group/project relative">
      <div
        className={`relative flex w-full items-center transition-colors duration-150 select-none ${getSelectionRoundClass(
          isEditMode && isChecked,
          false,
          false,
          'md',
        )} ${isEditMode && isChecked ? 'bg-bg-200/80' : isCurrent ? 'bg-bg-200/70' : 'hover:bg-bg-200/40'}`}
        {...(isEditMode
          ? {
              'data-selection-kind': 'project' as const,
              'data-selection-id': node.id,
              'aria-selected': isChecked,
            }
          : {})}
      >
        <button
          type="button"
          onClick={event => {
            if (isEditMode) {
              onToggleProjectSelection?.({ shiftKey: event.shiftKey })
              return
            }
            onSelect()
          }}
          className="flex flex-1 min-w-0 items-center gap-2 pl-1.5 pr-2 py-1.5 text-left cursor-default select-none"
          title={node.directory}
        >
          <span
            onClick={event => {
              if (isEditMode) return
              event.stopPropagation()
              onToggleExpanded()
            }}
            className="size-5 shrink-0 flex items-center justify-center text-text-400 hover:text-text-200"
            aria-hidden="true"
          >
            {isExpanded ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
          </span>
          <span
            className={`size-5 shrink-0 flex items-center justify-center rounded-[5px] text-[10px] font-bold ${
              node.vcs === 'git' ? 'bg-accent-main-100/10 text-accent-main-100' : 'bg-bg-300 text-text-300'
            }`}
            aria-hidden="true"
          >
            {node.vcs === 'git' ? initial : <FolderIcon size={13} className="text-text-400" />}
          </span>

          <span className="min-w-0 flex-1 flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 min-w-0">
              {renaming ? (
                <input
                  autoFocus
                  value={draftName}
                  onChange={event => setDraftName(event.target.value)}
                  onClick={event => event.stopPropagation()}
                  onBlur={commitRename}
                  onKeyDown={event => {
                    if (event.key === 'Enter') commitRename()
                    if (event.key === 'Escape') {
                      setRenaming(false)
                      setDraftName(node.name)
                    }
                    event.stopPropagation()
                  }}
                  className="min-w-0 flex-1 rounded border border-border-200/70 bg-bg-100 px-1 py-0.5 text-[length:var(--fs-sm)] text-text-100 outline-none"
                />
              ) : (
                <span className="min-w-0 truncate text-[length:var(--fs-sm)] font-medium text-text-200 group-hover/project:text-text-100">
                  {node.name}
                </span>
              )}
              {node.pinned && <PinIcon size={11} className="shrink-0 text-accent-main-100" />}
              {status && (
                <span className="relative shrink-0 flex items-center justify-center w-3 h-3">
                  <span className={`absolute w-1.5 h-1.5 rounded-full ${status.className}`} />
                  {status.pulse && (
                    <span className={`absolute w-1.5 h-1.5 rounded-full ${status.className} animate-ping opacity-50`} />
                  )}
                </span>
              )}
            </span>
            <span className="flex min-w-0 items-center gap-1 text-[length:var(--fs-xxs)] text-text-400/85">
              <span className="truncate">
                {node.sessionCount > 0
                  ? t('sidebar.projectSessionCount', { count: node.sessionCount, defaultValue: '{{count}} 个会话' })
                  : t('sidebar.projectNoSessions', { defaultValue: '还没有会话' })}
              </span>
              <span className="text-text-500/70">·</span>
              <span className="shrink-0">{relativeTime(node.lastActive, i18n.language)}</span>
              {branch && (
                <>
                  <span className="text-text-500/70">·</span>
                  <span className="flex shrink-0 items-center gap-0.5 text-text-400/85">
                    <GitBranchIcon size={10} />
                    <span className="max-w-[86px] truncate font-mono">{branch}</span>
                  </span>
                </>
              )}
            </span>
          </span>
        </button>

        {!isEditMode && (
          <span className="flex shrink-0 items-center gap-0.5 pr-1 opacity-0 group-hover/project:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={event => {
                event.stopPropagation()
                onNewSession()
              }}
              className="p-1 rounded-md text-text-400 hover:text-accent-main-100 hover:bg-accent-main-100/10"
              title={t('sidebar.newSessionInProject', {
                name: node.name,
                defaultValue: '在 {{name}} 新建会话',
              })}
              aria-label={t('sidebar.newSessionInProject', {
                name: node.name,
                defaultValue: '在 {{name}} 新建会话',
              })}
            >
              <PlusIcon size={14} />
            </button>
            <button
              ref={menuRef}
              type="button"
              onClick={event => {
                event.stopPropagation()
                setMenuOpen(open => !open)
              }}
              className="p-1 rounded-md text-text-400 hover:text-text-100 hover:bg-bg-300"
              aria-label={t('sidebar.projectActions', { defaultValue: '项目操作' })}
            >
              <MoreDotsIcon />
            </button>
          </span>
        )}
      </div>

      <DropdownMenu triggerRef={menuRef} isOpen={menuOpen} align="right" width="190px" zIndex={300}>
        <div className="p-1">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false)
              projectsStore.togglePin(node.serverId, node.id)
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[length:var(--fs-sm)] text-text-200 hover:bg-bg-200"
          >
            <PinIcon size={13} className="text-text-400" />
            {node.pinned
              ? t('sidebar.unpinProject', { defaultValue: '取消置顶' })
              : t('sidebar.pinProject', { defaultValue: '置顶项目' })}
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false)
              setDraftName(node.name)
              setRenaming(true)
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[length:var(--fs-sm)] text-text-200 hover:bg-bg-200"
          >
            <FolderIcon size={13} className="text-text-400" />
            {t('sidebar.renameProject', { defaultValue: '重命名…' })}
          </button>
          <div className="my-1 h-px bg-border-200/60" />
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false)
              setConfirmHide(true)
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[length:var(--fs-sm)] text-danger-100 hover:bg-danger-100/10"
          >
            <TrashIcon size={13} />
            {t('sidebar.hideProject', { defaultValue: '从侧栏隐藏' })}
          </button>
        </div>
      </DropdownMenu>

      <ConfirmDialog
        isOpen={confirmHide}
        onClose={() => setConfirmHide(false)}
        onConfirm={() => {
          setConfirmHide(false)
          onHide()
        }}
        title={t('sidebar.hideProject', { defaultValue: '从侧栏隐藏' })}
        description={t('sidebar.hideProjectConfirm', {
          name: node.name,
          defaultValue: '「{{name}}」会从侧栏隐藏，服务端项目与会话都会保留；再次打开该项目会重新出现。',
        })}
        confirmText={t('common:remove')}
        variant="warning"
      />
    </div>
  )
}

// ---------- 项目下的会话 ----------

interface ProjectSessionsProps extends SessionHandlers, EditModeProps {
  node: ProjectNode
  isExpanded: boolean
  selectedSessionId: string | null
  onNewSessionInProject: (node: ProjectNode, directory?: string) => void
}

/** 在系统文件管理器里定位 worktree 目录（仅桌面端可用） */
async function revealWorktreeDirectory(directory: string): Promise<void> {
  try {
    const { revealItemInDir } = await import('@tauri-apps/plugin-opener')
    await revealItemInDir(directory)
  } catch (error) {
    uiErrorHandler('reveal worktree', error)
  }
}

/**
 * 「主检出 / 某个 worktree」的分组行。
 *
 * 只在这一层确实存在时才渲染（见 ProjectSessions 的 showWorktreeGroups），
 * 没有 worktree 的项目仍旧是过去的扁平列表。
 */
function WorktreeGroupRow({
  group,
  expanded,
  sessionCount,
  lastActive,
  isCurrent,
  onToggle,
  onNewSession,
  onRemove,
}: {
  group: WorktreeSessionGroup
  expanded: boolean
  sessionCount: number
  lastActive: number
  isCurrent: boolean
  onToggle: () => void
  onNewSession?: () => void
  onRemove?: () => void
}) {
  const { t, i18n } = useTranslation(['chat', 'common'])
  const menuRef = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const canReveal = isTauri()
  const label = group.isRoot ? t('sidebar.worktreeMain', { defaultValue: '主检出' }) : group.label

  return (
    <div className={`group/wt relative rounded-md ${isCurrent ? 'bg-bg-200/50' : ''}`}>
      <div className="flex w-full items-center rounded-md transition-colors hover:bg-bg-200/40">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 cursor-default items-center gap-2 py-1 pl-1.5 pr-2 text-left select-none"
          title={group.directory}
        >
          <span className="flex size-4 shrink-0 items-center justify-center text-text-400" aria-hidden="true">
            {expanded ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
          </span>
          {group.isRoot ? (
            <FolderIcon size={12} className="shrink-0 text-text-400" />
          ) : (
            <GitWorktreeIcon size={12} className="shrink-0 text-text-400" />
          )}
          <span
            className={`min-w-0 flex-1 truncate text-[length:var(--fs-xs)] font-medium ${
              isCurrent ? 'text-text-100' : 'text-text-300 group-hover/wt:text-text-100'
            }`}
          >
            {label}
          </span>
          <span className="shrink-0 text-[length:var(--fs-xxs)] text-text-400/85 group-hover/wt:hidden">
            {t('sidebar.projectSessionCount', { count: sessionCount, defaultValue: '{{count}} 个会话' })}
            {sessionCount > 0 && (
              <>
                <span className="text-text-500/70"> · </span>
                {relativeTime(lastActive, i18n.language)}
              </>
            )}
          </span>
        </button>

        {!group.isRoot && (onNewSession || onRemove) && (
          <span className="hidden shrink-0 items-center gap-0.5 pr-1 group-hover/wt:flex focus-within:flex">
            <button
              type="button"
              onClick={event => {
                event.stopPropagation()
                onNewSession?.()
              }}
              className="rounded-md p-1 text-text-400 hover:bg-accent-main-100/10 hover:text-accent-main-100"
              title={t('sidebar.newSessionInWorktree', {
                name: label,
                defaultValue: '在 {{name}} 新建会话',
              })}
              aria-label={t('sidebar.newSessionInWorktree', {
                name: label,
                defaultValue: '在 {{name}} 新建会话',
              })}
            >
              <PlusIcon size={13} />
            </button>
            <button
              ref={menuRef}
              type="button"
              onClick={event => {
                event.stopPropagation()
                setMenuOpen(open => !open)
              }}
              className="rounded-md p-1 text-text-400 hover:bg-bg-300 hover:text-text-100"
              aria-label={t('sidebar.worktreeActions', { defaultValue: '工作区操作' })}
            >
              <MoreDotsIcon size={13} />
            </button>
          </span>
        )}
      </div>

      <DropdownMenu triggerRef={menuRef} isOpen={menuOpen} align="right" width="190px" zIndex={300}>
        <div className="p-1">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false)
              void copyTextToClipboard(group.directory)
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[length:var(--fs-sm)] text-text-200 hover:bg-bg-200"
          >
            <CopyIcon size={13} className="text-text-400" />
            {t('sidebar.copyWorktreePath', { defaultValue: '复制路径' })}
          </button>
          {canReveal && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false)
                void revealWorktreeDirectory(group.directory)
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[length:var(--fs-sm)] text-text-200 hover:bg-bg-200"
            >
              <FolderOpenIcon size={13} className="text-text-400" />
              {t('sidebar.revealWorktree', { defaultValue: '在文件管理器中显示' })}
            </button>
          )}
          <div className="my-1 h-px bg-border-200/60" />
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false)
              onRemove?.()
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[length:var(--fs-sm)] text-danger-100 hover:bg-danger-100/10"
          >
            <TrashIcon size={13} />
            {t('sidebar.removeWorktree', { defaultValue: '移除工作区' })}
          </button>
        </div>
      </DropdownMenu>
    </div>
  )
}

function ProjectSessions({
  node,
  isExpanded,
  selectedSessionId,
  onNewSessionInProject,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  expandedChildSessionIds,
  inlineChildSessions,
  onSelectChildSession,
  isEditMode,
  selectedSessionIds,
  onToggleSessionSelection,
}: ProjectSessionsProps) {
  const { t } = useTranslation(['chat', 'common'])
  const { sidebarFolderRecentsShowDiff } = useLayoutStore()
  const { preferTouchUi } = useInputCapabilities()
  const isMobile = useIsMobile()
  const { sessions, isLoading, isLoadingMore, hasMore, loadMore, error } = useProjectSessions({
    serverId: node.serverId,
    projectIds: node.samePathProjectIds,
    enabled: isExpanded,
  })
  const worktreesByProject = useProjectWorktrees(node.serverId, node.samePathProjectIds)
  // 同路径可能有多个 project id：worktree 列表按目录合并，项目根由 summarizeWorktrees 筛掉
  const worktrees = useMemo(
    () =>
      summarizeWorktrees(
        node.samePathProjectIds.flatMap(projectId => worktreesByProject[projectId] ?? []),
        node.directory,
      ),
    [node.directory, node.samePathProjectIds, worktreesByProject],
  )
  const [pendingDelete, setPendingDelete] = useState<ApiSession | null>(null)
  const [pendingRemove, setPendingRemove] = useState<WorktreeSessionGroup | null>(null)
  // 默认只看本周：项目一多、会话一多，展开哪个项目都是一屏，焦点全丢
  const [showOlder, setShowOlder] = useState(false)
  // worktree 分组默认收起，只记用户手动改过的那些
  const [groupOverrides, setGroupOverrides] = useState<Record<string, boolean>>({})

  if (!isExpanded) return null

  if (isLoading && sessions.length === 0) {
    return (
      <div className="flex items-center gap-2 px-2 py-1.5 pl-9" aria-busy="true">
        <SpinnerIcon size={12} className="animate-spin text-text-400" />
      </div>
    )
  }

  if (sessions.length === 0) {
    return (
      <div className="px-2 py-1 pl-9 text-[length:var(--fs-xs)] text-text-400/60">
        {error
          ? t('sidebar.loadFailed')
          : t('sidebar.projectEmptyHint', { defaultValue: '还没有会话，点项目行的 ＋ 开始' })}
      </div>
    )
  }

  const selectedId = selectedSessionId ? splitSessionKey(selectedSessionId).sessionId : null
  const groups = groupSessionsByWorktree(sessions, worktrees, node.directory)
  const rootGroup = groups[0]
  // 正在看的会话即使更早也留着，否则点进去那一行会当场消失
  const visibleSessions = (list: ApiSession[]) =>
    showOlder
      ? list
      : list.filter(session => session.id === selectedId || isWithinRecentWindow(sessionUpdatedAt(session)))

  const groupViews = groups.map(group => ({ group, sessions: visibleSessions(group.sessions) }))
  // 当前会话所在的 worktree：即便它还没有会话记录（索引还没到）也要占位
  const selectedDirectory = sessionDirectory(
    node.sessions.find(session => session.id === selectedId) ?? sessions.find(session => session.id === selectedId),
  )
  const currentWorktreeView = selectedDirectory
    ? groupViews.find(view => !view.group.isRoot && isSameDirectory(view.group.directory, selectedDirectory))
    : undefined
  const worktreeViews = groupViews.slice(1).filter(view => view.sessions.length > 0 || view === currentWorktreeView)
  // 只有「真的有 worktree 带来可见会话」时才多一层；移动端不套二级
  const showWorktreeGroups = !isMobile && worktreeViews.length > 0

  const visibleCount = groupViews.reduce((sum, view) => sum + view.sessions.length, 0)
  const olderCount = sessions.length - visibleCount
  const flatVisible = showOlder
    ? sessions
    : sessions.filter(session => session.id === selectedId || isWithinRecentWindow(sessionUpdatedAt(session)))

  const handleLoadMore = () => {
    const revealsFetched = !showOlder && olderCount > 0
    if (!showOlder) setShowOlder(true)
    if (!revealsFetched && hasMore) void loadMore()
  }

  const showMoreButton = olderCount > 0 || hasMore

  const isGroupExpanded = (group: WorktreeSessionGroup) =>
    groupOverrides[group.directory] ?? (group.isRoot || group.sessions.some(session => session.id === selectedId))

  const toggleGroup = (group: WorktreeSessionGroup) => {
    setGroupOverrides(previous => ({ ...previous, [group.directory]: !isGroupExpanded(group) }))
  }

  const lastActiveOf = (list: ApiSession[]) => (list.length > 0 ? sessionUpdatedAt(list[0]) : 0)

  const handleRemoveWorktree = async () => {
    if (!pendingRemove) return
    const directory = pendingRemove.directory
    setPendingRemove(null)
    try {
      // worktree 可能挂在同路径的任一 project id 下（git 身份 vs 路径 hash 身份）
      const ownerId =
        node.samePathProjectIds.find(projectId =>
          (worktreesByProject[projectId] ?? []).some(entry => isSameDirectory(entry.directory, directory)),
        ) ?? node.id
      await worktreeStore.remove(node.serverId, ownerId, directory)
    } catch (removeError) {
      uiErrorHandler('remove worktree', removeError)
    }
  }

  const renderSessionRow = (session: ApiSession, index: number, list: ApiSession[]) => {
    const isChecked = selectedSessionIds?.has(session.id) ?? false
    const prevChecked = isEditMode && index > 0 && (selectedSessionIds?.has(list[index - 1].id) ?? false)
    const nextChecked = isEditMode && index < list.length - 1 && (selectedSessionIds?.has(list[index + 1].id) ?? false)
    return (
      <div key={session.id}>
        <SessionListItem
          session={session}
          activeSessionKey={sessionKeyFor(node.serverId, session.id)}
          isSelected={!!selectedSessionId && session.id === selectedId}
          onSelect={() => onSelectSession({ ...session, serverId: node.serverId })}
          onRename={newTitle => onRenameSession(session, newTitle)}
          onDelete={() => setPendingDelete(session)}
          preferTouchUi={preferTouchUi}
          density="minimal"
          showStats={sidebarFolderRecentsShowDiff}
          showDirectory={false}
          isEditMode={isEditMode}
          isChecked={isChecked}
          checkedPrev={prevChecked}
          checkedNext={nextChecked}
          onToggleCheck={
            onToggleSessionSelection ? options => onToggleSessionSelection(session.id, options) : undefined
          }
        />
        {onSelectChildSession && (expandedChildSessionIds?.has(session.id) || inlineChildSessions?.has(session.id)) && (
          <SessionChildrenSlot
            parentSession={session}
            serverId={node.serverId}
            selectedSessionId={selectedSessionId}
            fetchAll={expandedChildSessionIds?.has(session.id)}
            children={inlineChildSessions?.get(session.id)}
            onSelect={onSelectChildSession}
            isEditMode={isEditMode}
            selectedSessionIds={selectedSessionIds}
            onToggleSessionSelection={onToggleSessionSelection}
          />
        )}
        <SessionShellsSlot parentSession={session} serverId={node.serverId} />
      </div>
    )
  }

  return (
    <>
      <div onTouchStart={event => event.stopPropagation()}>
        {!showWorktreeGroups && flatVisible.map((session, index) => renderSessionRow(session, index, flatVisible))}

        {showWorktreeGroups && (
          <>
            <WorktreeGroupRow
              group={rootGroup}
              expanded={isGroupExpanded(rootGroup)}
              sessionCount={rootGroup.sessions.length}
              lastActive={lastActiveOf(rootGroup.sessions)}
              isCurrent={!currentWorktreeView && groupViews[0].sessions.length > 0}
              onToggle={() => toggleGroup(rootGroup)}
            />
            {isGroupExpanded(rootGroup) && groupViews[0].sessions.length > 0 && (
              <div className="pl-2">
                {groupViews[0].sessions.map((session, index, list) => renderSessionRow(session, index, list))}
              </div>
            )}

            {worktreeViews.map(view => (
              <div key={view.group.directory}>
                <WorktreeGroupRow
                  group={view.group}
                  expanded={isGroupExpanded(view.group)}
                  sessionCount={view.group.sessions.length}
                  lastActive={lastActiveOf(view.group.sessions)}
                  isCurrent={view === currentWorktreeView}
                  onToggle={() => toggleGroup(view.group)}
                  onNewSession={() => onNewSessionInProject(node, view.group.directory)}
                  onRemove={() => setPendingRemove(view.group)}
                />
                {isGroupExpanded(view.group) && view.sessions.length > 0 && (
                  <div className="pl-2">
                    {view.sessions.map((session, index, list) => renderSessionRow(session, index, list))}
                  </div>
                )}
              </div>
            ))}
          </>
        )}

        {showMoreButton && (
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoadingMore && olderCount === 0}
            className="group w-full rounded-md px-2 py-1.5 pl-9 text-left text-[length:var(--fs-xs)] text-text-400/85 transition-colors hover:text-text-200 disabled:cursor-default disabled:opacity-70"
          >
            <span className="flex items-center gap-1.5">
              {olderCount > 0
                ? t('sidebar.loadOlderSessions', {
                    count: olderCount,
                    defaultValue: '加载更早的会话',
                  })
                : isLoadingMore
                  ? t('common:loadingMore')
                  : t('sidebar.loadMoreChats', { defaultValue: '加载更多会话' })}
              {isLoadingMore && olderCount === 0 ? (
                <SpinnerIcon size={12} className="animate-spin" />
              ) : (
                <ChevronDownIcon size={12} />
              )}
            </span>
          </button>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (pendingDelete) await onDeleteSession(pendingDelete)
          setPendingDelete(null)
        }}
        title={t('sidebar.deleteChat')}
        description={t('sidebar.deleteChatConfirm')}
        confirmText={t('common:delete')}
        variant="danger"
      />

      <ConfirmDialog
        isOpen={!!pendingRemove}
        onClose={() => setPendingRemove(null)}
        onConfirm={() => void handleRemoveWorktree()}
        title={t('sidebar.removeWorktree', { defaultValue: '移除工作区' })}
        description={t('sidebar.removeWorktreeConfirm', {
          name: pendingRemove?.label ?? '',
          defaultValue: '「{{name}}」这个工作区目录会被删除，未提交的改动会丢失；项目主检出不受影响。',
        })}
        confirmText={t('common:remove')}
        variant="danger"
      />
    </>
  )
}

// ---------- 置顶会话 ----------

function PinnedSection({
  sessions,
  unavailableEntries,
  selectedSessionId,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  isEditMode,
  selectedSessionIds,
  onToggleSessionSelection,
  showStats,
}: {
  sessions: ApiSession[]
  unavailableEntries: PinnedSessionEntry[]
  selectedSessionId: string | null
  onSelectSession: (session: ApiSession & { serverId?: string }) => void
  onRenameSession: (session: ApiSession, newTitle: string) => Promise<void> | void
  onDeleteSession: (session: ApiSession) => Promise<void> | void
  isEditMode?: boolean
  selectedSessionIds?: Set<string>
  onToggleSessionSelection?: (sessionId: string, options?: { shiftKey?: boolean }) => void
  showStats: boolean
}) {
  const { t } = useTranslation(['commands', 'chat', 'common'])
  const { preferTouchUi } = useInputCapabilities()
  const [expanded, setExpanded] = useState(true)
  const [pendingDelete, setPendingDelete] = useState<ApiSession | null>(null)

  if (sessions.length === 0 && unavailableEntries.length === 0) return null

  return (
    <div className="group/project relative">
      <button
        type="button"
        onClick={() => setExpanded(value => !value)}
        className="flex w-full items-center gap-2 rounded-md pl-1.5 pr-2 py-1.5 text-left hover:bg-bg-200/40 select-none"
      >
        <span className="size-5 shrink-0 flex items-center justify-center text-text-400">
          {expanded ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
        </span>
        <PinIcon size={13} className="shrink-0 text-accent-main-100" />
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-sm)] font-medium text-text-300">
          {t('sessions.pinned')}
        </span>
      </button>

      {expanded && (
        <div onTouchStart={event => event.stopPropagation()}>
          {sessions.map((session, index) => {
            const isChecked = selectedSessionIds?.has(session.id) ?? false
            const prevChecked = isEditMode && index > 0 && (selectedSessionIds?.has(sessions[index - 1].id) ?? false)
            const nextChecked =
              isEditMode && index < sessions.length - 1 && (selectedSessionIds?.has(sessions[index + 1].id) ?? false)
            return (
              <SessionListItem
                key={session.id}
                session={session}
                isSelected={!!selectedSessionId && session.id === splitSessionKey(selectedSessionId).sessionId}
                onSelect={() => onSelectSession(session)}
                onRename={newTitle => onRenameSession(session, newTitle)}
                onDelete={() => setPendingDelete(session)}
                preferTouchUi={preferTouchUi}
                density="minimal"
                showStats={showStats}
                showDirectory={false}
                isEditMode={isEditMode}
                isChecked={isChecked}
                checkedPrev={prevChecked}
                checkedNext={nextChecked}
                onToggleCheck={
                  onToggleSessionSelection ? options => onToggleSessionSelection(session.id, options) : undefined
                }
              />
            )
          })}

          {unavailableEntries.map(entry => (
            <div key={entry.sessionId} className="group flex items-center gap-2 px-2 py-1.5 pl-9 text-text-500">
              <span className="min-w-0 flex-1 truncate text-[length:var(--fs-sm)]">
                {entry.title || `${entry.sessionId.slice(0, 12)}...`}
              </span>
              <span className="shrink-0 text-[length:var(--fs-xxs)] text-text-500 group-hover:hidden">
                {t('sessions.unavailable')}
              </span>
              <button
                type="button"
                onClick={() => pinnedSessionsStore.unpin(entry.sessionId)}
                className="hidden shrink-0 rounded p-1 text-accent-main-100 hover:text-accent-main-200 group-hover:block"
                aria-label={t('sessions.unpin')}
              >
                <PinIcon size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (pendingDelete) await onDeleteSession(pendingDelete)
          setPendingDelete(null)
        }}
        title={t('sidebar.deleteChat', { ns: 'chat' })}
        description={t('sidebar.deleteChatConfirm', { ns: 'chat' })}
        confirmText={t('common:delete')}
        variant="danger"
      />
    </div>
  )
}

// ---------- 全部会话 ----------

function allSessionBucket(updated: number, now = Date.now()): 'today' | 'yesterday' | 'week' | 'earlier' {
  const age = now - updated
  if (age < DAY_MS) return 'today'
  if (age < 2 * DAY_MS) return 'yesterday'
  // 边界与默认展示窗口同一个常量：折叠线以上永远只可能是今天/昨天/本周
  if (updated >= recentCutoff(now)) return 'week'
  return 'earlier'
}

function ServerAllSessions({
  serverId,
  serverCount,
  filter,
  onFilterChange,
  selectedSessionId,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  isEditMode,
  selectedSessionIds,
  onToggleSessionSelection,
}: {
  serverId: string
  serverCount: number
  filter: string
  selectedSessionId: string | null
  onFilterChange: (value: string) => void
} & Omit<SessionHandlers, 'expandedChildSessionIds' | 'inlineChildSessions' | 'onSelectChildSession'> &
  EditModeProps) {
  const { t } = useTranslation(['chat', 'common'])
  const { projects, isLoading } = useProjects(serverId)
  const [pendingDelete, setPendingDelete] = useState<ApiSession | null>(null)
  // 全部会话取的是服务器索引（首页 200 条），到底前可以继续翻页
  const index = useSyncExternalStore(
    sessionIndexStore.subscribe,
    () => sessionIndexStore.getSnapshot(serverId),
    () => sessionIndexStore.getSnapshot(serverId),
  )
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  // 与项目视图一致：默认只看本周，更早的折叠起来
  const [showOlder, setShowOlder] = useState(false)

  const rows = useMemo(
    () =>
      projects
        .flatMap(node =>
          node.sessions
            .filter(() => filter === 'all' || filter === node.key)
            .map(session => ({ node, session, updated: sessionUpdatedAt(session) })),
        )
        .sort((a, b) => b.updated - a.updated),
    [filter, projects],
  )

  const selectedId = selectedSessionId ? splitSessionKey(selectedSessionId).sessionId : null
  const visibleRows = useMemo(
    () => (showOlder ? rows : rows.filter(row => row.session.id === selectedId || isWithinRecentWindow(row.updated))),
    [rows, selectedId, showOlder],
  )
  const olderCount = rows.length - visibleRows.length

  const chips = projects.filter(node => node.sessionCount > 0)

  // 时间分组标签：同一 bucket 的连续行只在第一行显示表头
  const groupedRows = useMemo(() => {
    const bucketOf = (row?: (typeof visibleRows)[number]) => (row ? allSessionBucket(row.updated) : '')
    return visibleRows.map((row, index) => {
      const bucket = bucketOf(row)
      return { ...row, bucket, showLabel: bucket !== bucketOf(visibleRows[index - 1]) }
    })
  }, [visibleRows])

  const handleLoadMore = () => {
    const revealsFetched = !showOlder && olderCount > 0
    if (!showOlder) setShowOlder(true)
    if (revealsFetched) return
    setIsLoadingMore(true)
    void sessionIndexStore
      .loadMore(serverId)
      .catch(() => {})
      .finally(() => setIsLoadingMore(false))
  }

  if (isLoading && projects.length === 0) {
    return (
      <div className="flex items-center gap-2 px-2 py-3 text-[length:var(--fs-xs)] text-text-400/70">
        <SpinnerIcon size={12} className="animate-spin" />
        {t('sidebar.loadingProjects', { defaultValue: '正在读取项目…' })}
      </div>
    )
  }

  if (projects.length === 0) {
    return serverCount > 1 ? null : (
      <div className="px-3 py-10 text-center text-[length:var(--fs-xs)] text-text-400/70">
        {t('sidebar.noProjectsWithSessions', { defaultValue: '还没有任何会话' })}
      </div>
    )
  }

  return (
    <div>
      {serverCount > 1 && (
        <div className="px-2 pb-1 pt-2 text-[length:var(--fs-xxs)] font-semibold uppercase tracking-wider text-text-400/80">
          {serverStore.getServer(serverId)?.name ?? serverId}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 px-1 pb-1 pt-1">
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className={`rounded-full border px-2 py-0.5 text-[length:var(--fs-xxs)] ${
            filter === 'all'
              ? 'border-transparent bg-accent-main-100/12 font-medium text-accent-main-100'
              : 'border-border-200/70 text-text-300'
          }`}
        >
          {t('sidebar.allSessionsFilterAll', { defaultValue: '全部' })}
        </button>
        {chips.map(node => (
          <button
            key={node.key}
            type="button"
            onClick={() => onFilterChange(node.key)}
            className={`max-w-[130px] truncate rounded-full border px-2 py-0.5 text-[length:var(--fs-xxs)] ${
              filter === node.key
                ? 'border-transparent bg-accent-main-100/12 font-medium text-accent-main-100'
                : 'border-border-200/70 text-text-300'
            }`}
            title={node.name}
          >
            {node.name}
          </button>
        ))}
      </div>

      {groupedRows.map(({ node, session, bucket, showLabel }) => {
        const label =
          bucket === 'today'
            ? t('sidebar.timeToday', { defaultValue: '今天' })
            : bucket === 'yesterday'
              ? t('sidebar.timeYesterday', { defaultValue: '昨天' })
              : bucket === 'week'
                ? t('sidebar.timeThisWeek', { defaultValue: '本周' })
                : t('sidebar.timeEarlier', { defaultValue: '更早' })
        // 会话目录落在项目根之外 = 在 worktree 里跑；补一个标识，否则同一项目的
        // 两条会话看起来完全一样
        const sessionDir = sessionDirectory(session)
        const worktree =
          sessionDir && node.directory && !projectContainsDirectory(node.directory, sessionDir)
            ? worktreeLabel(sessionDir)
            : null

        return (
          <div key={`${serverId}:${session.id}`}>
            {showLabel && (
              <div className="px-2 pb-1 pt-2 text-[length:var(--fs-xxs)] font-semibold uppercase tracking-wider text-text-400/80">
                {label}
              </div>
            )}
            <SessionListItem
              session={session}
              activeSessionKey={sessionKeyFor(serverId, session.id)}
              isSelected={!!selectedSessionId && selectedSessionId === sessionKeyFor(serverId, session.id)}
              onSelect={() => onSelectSession({ ...session, serverId })}
              onRename={newTitle => onRenameSession(session, newTitle)}
              onDelete={() => setPendingDelete(session)}
              preferTouchUi={false}
              density="minimal"
              showStats={false}
              showDirectory={false}
              subtitle={
                <>
                  <span className="max-w-[140px] truncate rounded bg-bg-300/70 px-1 py-[1px] text-text-300">
                    {node.name}
                  </span>
                  {worktree && (
                    <span
                      className="flex max-w-[120px] items-center gap-0.5 rounded bg-bg-300/70 px-1 py-[1px] text-text-400"
                      title={sessionDir}
                    >
                      <GitWorktreeIcon size={10} className="shrink-0" />
                      <span className="truncate">{worktree}</span>
                    </span>
                  )}
                  {serverCount > 1 && (
                    <span className="rounded bg-info-100/10 px-1 py-[1px] text-info-100">
                      {serverStore.getServer(serverId)?.name ?? serverId}
                    </span>
                  )}
                </>
              }
              isEditMode={isEditMode}
              isChecked={selectedSessionIds?.has(session.id) ?? false}
              onToggleCheck={
                onToggleSessionSelection ? options => onToggleSessionSelection(session.id, options) : undefined
              }
            />
          </div>
        )
      })}

      {(olderCount > 0 || index.hasMore) && (
        <button
          type="button"
          onClick={handleLoadMore}
          disabled={isLoadingMore && olderCount === 0}
          className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-[length:var(--fs-xs)] text-text-400/85 transition-colors hover:text-text-200 disabled:cursor-default disabled:opacity-70"
        >
          <span className="flex items-center gap-1.5">
            {olderCount > 0
              ? t('sidebar.loadOlderSessions', { count: olderCount, defaultValue: '加载更早的会话' })
              : isLoadingMore
                ? t('common:loadingMore')
                : t('sidebar.loadMoreChats', { defaultValue: '加载更多会话' })}
            {isLoadingMore && olderCount === 0 ? (
              <SpinnerIcon size={12} className="animate-spin" />
            ) : (
              <ChevronDownIcon size={12} />
            )}
          </span>
        </button>
      )}

      <ConfirmDialog
        isOpen={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (pendingDelete) await onDeleteSession(pendingDelete)
          setPendingDelete(null)
        }}
        title={t('sidebar.deleteChat')}
        description={t('sidebar.deleteChatConfirm')}
        confirmText={t('common:delete')}
        variant="danger"
      />
    </div>
  )
}

function AllSessionsList({
  serverIds,
  selectedSessionId,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  isEditMode,
  selectedSessionIds,
  onToggleSessionSelection,
}: { serverIds: string[]; selectedSessionId: string | null } & Omit<
  SessionHandlers,
  'expandedChildSessionIds' | 'inlineChildSessions' | 'onSelectChildSession'
> &
  EditModeProps) {
  const [filter, setFilter] = useState('all')

  return (
    <div className="px-1.5 pb-2">
      {serverIds.map(serverId => (
        <ServerAllSessions
          key={serverId}
          serverId={serverId}
          serverCount={serverIds.length}
          filter={filter}
          onFilterChange={setFilter}
          selectedSessionId={selectedSessionId}
          onSelectSession={onSelectSession}
          onRenameSession={onRenameSession}
          onDeleteSession={onDeleteSession}
          isEditMode={isEditMode}
          selectedSessionIds={selectedSessionIds}
          onToggleSessionSelection={onToggleSessionSelection}
        />
      ))}
    </div>
  )
}

// ---------- 服务器分组 ----------

function ServerProjects({
  serverId,
  showHeader,
  currentDirectory,
  focusedServerId,
  selectedSessionId,
  ...props
}: { serverId: string; showHeader: boolean } & Omit<
  ProjectsPaneProps,
  'serverIds' | 'multiServer' | 'mode' | 'pinnedSessions' | 'unavailablePinnedEntries' | 'onOpenProjectDialog'
>) {
  const { t } = useTranslation(['chat', 'settings'])
  const { projects, isLoading } = useProjects(serverId)
  const { getHealth } = useServerStore()
  const server = serverStore.getServer(serverId)
  const health = getHealth(serverId)
  const [collapsed, setCollapsed] = useState(false)
  // 默认只列本周还在动的项目：置顶和当前项目例外，否则正在看的会话会失去归属
  const [showOlder, setShowOlder] = useState(false)
  const online = health?.status === 'online'

  // 多个项目根都包含当前目录时只认最深的一个：否则 home / ~/work 这类上层目录
  // 会和真正的项目同时高亮、各自自动展开，还会永远跳过 7 天窗口。
  // worktree 目录在项目根之外，由 useCurrentProject 里的 worktree 精确匹配兜住。
  const currentProject = useCurrentProject(
    serverId,
    projects,
    focusedServerId && focusedServerId !== serverId ? undefined : currentDirectory,
  )
  const currentProjectKey = currentProject?.key

  const visibleProjects = useMemo(() => {
    if (showOlder) return projects
    const selectedId = selectedSessionId ? splitSessionKey(selectedSessionId).sessionId : null
    return projects.filter(node => {
      if (node.pinned) return true
      // 正在看的会话所属项目：目录没跟着切（比如从「全部会话」点老会话）时也要留住
      if (selectedId && node.sessions.some(session => session.id === selectedId)) return true
      if (node.key === currentProjectKey) return true
      return isWithinRecentWindow(node.lastActive)
    })
  }, [currentProjectKey, projects, selectedSessionId, showOlder])

  const olderCount = projects.length - visibleProjects.length

  return (
    <div className="mb-1">
      {showHeader && (
        <button
          type="button"
          onClick={() => setCollapsed(value => !value)}
          className="mt-1 flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-bg-200/40 select-none"
          title={server?.url ?? serverId}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${online ? 'bg-success-100' : 'bg-text-500/50'}`} />
          <span className="min-w-0 flex-1 truncate text-[length:var(--fs-xs)] font-semibold uppercase tracking-wider text-text-400">
            {server?.name ?? serverId}
          </span>
          {isWslServerId(serverId) && (
            <span className="shrink-0 rounded bg-info-100/10 px-1.5 py-0.5 text-[9.5px] font-medium text-info-100">
              {t('wsl.server.label', { ns: 'settings', defaultValue: 'WSL' })}
            </span>
          )}
          <span className="shrink-0 text-text-400">
            {collapsed ? <ChevronRightIcon size={12} /> : <ChevronDownIcon size={12} />}
          </span>
        </button>
      )}

      {!collapsed &&
        (isLoading && projects.length === 0 ? (
          <div className="flex items-center gap-2 px-2 py-2 pl-3 text-[length:var(--fs-xs)] text-text-400/70">
            <SpinnerIcon size={12} className="animate-spin" />
            {t('sidebar.loadingProjects', { defaultValue: '正在读取项目…' })}
          </div>
        ) : projects.length === 0 ? (
          <div className="px-3 py-2 text-[length:var(--fs-xs)] text-text-400/60">
            {t('sidebar.noProjects', { defaultValue: '还没有项目' })}
          </div>
        ) : (
          <>
            {visibleProjects.map(node => (
              <ProjectGroup
                key={node.key}
                node={node}
                {...props}
                selectedSessionId={selectedSessionId}
                currentProjectKey={currentProjectKey}
              />
            ))}
            {olderCount > 0 && (
              <button
                type="button"
                onClick={() => setShowOlder(true)}
                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 pl-3 text-left text-[length:var(--fs-xs)] text-text-400/85 transition-colors hover:text-text-200"
              >
                <ChevronDownIcon size={12} />
                {t('sidebar.loadOlderProjects', { count: olderCount, defaultValue: '加载更早的项目' })}
              </button>
            )}
          </>
        ))}
    </div>
  )
}

function ProjectGroup({
  node,
  selectedSessionId,
  currentProjectKey,
  onSelectProject,
  onNewSessionInProject,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  expandedChildSessionIds,
  inlineChildSessions,
  onSelectChildSession,
  isEditMode,
  selectedSessionIds,
  selectedProjectIds,
  onToggleSessionSelection,
  onToggleProjectSelection,
}: {
  node: ProjectNode
} & Omit<
  ProjectsPaneProps,
  | 'serverIds'
  | 'multiServer'
  | 'mode'
  | 'onOpenProjectDialog'
  | 'pinnedSessions'
  | 'unavailablePinnedEntries'
  | 'onSelectProject'
  | 'onNewSessionInProject'
  | 'currentDirectory'
  | 'focusedServerId'
> & {
    onSelectProject: (node: ProjectNode) => void
    onNewSessionInProject: (node: ProjectNode) => void
    /** 唯一命中当前目录的项目 key（最深匹配）；缺省时没有项目算当前 */
    currentProjectKey?: string
  }) {
  const isCurrent = currentProjectKey === node.key
  // 展开态派生自「当前目录」：用户没手动折叠过就自动展开，折叠/展开后以手动状态为准
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null)
  const expanded = expandedOverride ?? isCurrent

  const isChecked = selectedProjectIds?.has(node.id) ?? false

  return (
    <div className="relative">
      <ProjectRow
        node={node}
        isExpanded={expanded}
        isCurrent={isCurrent}
        isChecked={isChecked}
        onSelect={() => {
          onSelectProject(node)
          setExpandedOverride(true)
        }}
        onToggleExpanded={() => setExpandedOverride(value => !(value ?? isCurrent))}
        onNewSession={() => onNewSessionInProject(node)}
        onRenameProject={async name => {
          try {
            const updated = await updateProject(node.id, { name }, undefined, node.serverId)
            projectsStore.patch(node.serverId, updated)
          } catch (error) {
            uiErrorHandler('rename project', error)
          }
        }}
        onHide={() => projectsStore.hide(node.serverId, node.id)}
        isEditMode={isEditMode}
        onToggleProjectSelection={
          onToggleProjectSelection ? options => onToggleProjectSelection(node.id, options) : undefined
        }
      />
      <div className="pl-3">
        <ProjectSessions
          node={node}
          isExpanded={expanded}
          selectedSessionId={selectedSessionId}
          onNewSessionInProject={onNewSessionInProject}
          onSelectSession={onSelectSession}
          onRenameSession={onRenameSession}
          onDeleteSession={onDeleteSession}
          expandedChildSessionIds={expandedChildSessionIds}
          inlineChildSessions={inlineChildSessions}
          onSelectChildSession={onSelectChildSession}
          isEditMode={isEditMode}
          selectedSessionIds={selectedSessionIds}
          onToggleSessionSelection={onToggleSessionSelection}
        />
      </div>
    </div>
  )
}

// ---------- 入口 ----------

export function ProjectsPane({
  serverIds,
  multiServer,
  selectedSessionId,
  currentDirectory,
  focusedServerId,
  onSelectProject,
  onNewSessionInProject,
  onOpenProjectDialog,
  pinnedSessions,
  unavailablePinnedEntries,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  expandedChildSessionIds,
  inlineChildSessions,
  onSelectChildSession,
  isEditMode,
  selectedSessionIds,
  selectedProjectIds,
  onToggleSessionSelection,
  onToggleProjectSelection,
  mode,
}: ProjectsPaneProps) {
  const { t } = useTranslation(['chat', 'common'])
  const { sidebarFolderRecentsShowDiff } = useLayoutStore()

  if (mode === 'all') {
    return (
      <AllSessionsList
        serverIds={serverIds}
        selectedSessionId={selectedSessionId}
        onSelectSession={onSelectSession}
        onRenameSession={onRenameSession}
        onDeleteSession={onDeleteSession}
        isEditMode={isEditMode}
        selectedSessionIds={selectedSessionIds}
        onToggleSessionSelection={onToggleSessionSelection}
      />
    )
  }

  return (
    <div className="px-1.5 pb-2">
      {!multiServer && pinnedSessions && (
        <PinnedSection
          sessions={pinnedSessions}
          unavailableEntries={unavailablePinnedEntries ?? []}
          selectedSessionId={selectedSessionId}
          onSelectSession={onSelectSession}
          onRenameSession={onRenameSession}
          onDeleteSession={onDeleteSession}
          isEditMode={isEditMode}
          selectedSessionIds={selectedSessionIds}
          onToggleSessionSelection={onToggleSessionSelection}
          showStats={sidebarFolderRecentsShowDiff}
        />
      )}

      {serverIds.map(serverId => (
        <ServerProjects
          key={serverId}
          serverId={serverId}
          showHeader={multiServer}
          selectedSessionId={selectedSessionId}
          currentDirectory={currentDirectory}
          focusedServerId={focusedServerId}
          onSelectProject={onSelectProject}
          onNewSessionInProject={onNewSessionInProject}
          onSelectSession={onSelectSession}
          onRenameSession={onRenameSession}
          onDeleteSession={onDeleteSession}
          expandedChildSessionIds={expandedChildSessionIds}
          inlineChildSessions={inlineChildSessions}
          onSelectChildSession={onSelectChildSession}
          isEditMode={isEditMode}
          selectedSessionIds={selectedSessionIds}
          selectedProjectIds={selectedProjectIds}
          onToggleSessionSelection={onToggleSessionSelection}
          onToggleProjectSelection={onToggleProjectSelection}
        />
      ))}

      <button
        type="button"
        onClick={onOpenProjectDialog}
        className="mt-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[length:var(--fs-xs)] text-text-400 hover:bg-bg-200/50 hover:text-text-200"
      >
        <PlusIcon size={13} />
        {t('sidebar.openProject', { defaultValue: '打开其他项目…' })}
      </button>
    </div>
  )
}
