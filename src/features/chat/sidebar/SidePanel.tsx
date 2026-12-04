import { useCallback, useMemo, useState, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ProjectsPane } from './ProjectsPane'
import { SearchResults } from './SearchResults'
import { SessionShellsSlot } from './SessionShellsSlot'
import { shellInventoryStore, useShellActiveSessionIds } from '../../../store/shellInventoryStore'
import { useMultiServerStore, multiServerStore } from '../../../store/multiServerStore'
import { projectsStore } from '../../../store/projectsStore'
import { useServerStore } from '../../../hooks/useServerStore'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { ActiveSessionItem } from './ActiveSessionItem'
import { NotificationItem } from './NotificationItem'
import { SidebarFooter } from './SidebarFooter'
import { buildActiveSessionTree } from './activeSessionTree'
import { getParentPath } from './sidebarUtils'
import {
  SidebarIcon,
  FolderIcon,
  GlobeIcon,
  PlusIcon,
  NewChatIcon,
  TrashIcon,
  SearchIcon,
  CloseIcon,
  ChevronDownIcon,
  ListFilterIcon,
  FolderMinusIcon,
  CheckIcon,
} from '../../../components/Icons'
import { useDirectory, useKeybindingLabel, useVcsInfo } from '../../../hooks'
import { useProjects, type ProjectNode } from '../../../hooks/useProjects'
import { useSessionContext } from '../../../contexts/useSessionContext'
import { useLayoutStore, childSessionStore } from '../../../store'
import { useBusySessions, useBusyCount, type ActiveSessionEntry } from '../../../store/activeSessionStore'
import { notificationStore, useNotifications, useUnreadNotificationCount } from '../../../store/notificationStore'
import { pinnedSessionsStore } from '../../../store/pinnedSessionsStore'
import { serverStore } from '../../../store/serverStore'
import type { NotificationEntry } from '../../../store/notificationStore'
import { updateSession, deleteSession as apiDeleteSession, getSession, type ApiSession } from '../../../api'
import { isSameDirectory, normalizeToForwardSlash } from '../../../utils'
import { healthToConnectionDisplay } from '../../../utils/connectionDisplay'
import { createSessionPlaceholder } from '../../../utils/sessionPlaceholder'
import { makeSessionKey, splitSessionKey } from '../../../utils/sessionKey'
import { uiErrorHandler } from '../../../utils'

// 侧边栏设计模式：
// - 按钮结构统一，不因 expanded/collapsed 改变 DOM
// - 按钮内容使用 -translate-x-2 让图标在收起时居中
// - 文字用 opacity 过渡，不改变布局
// - 收起宽度 49px，展开宽度 288px

interface SidePanelProps {
  onNewSession: () => void
  onSelectSession: (session: ApiSession) => void
  onCloseMobile?: () => void
  selectedSessionId: string | null
  onAddProject: () => void
  isMobile?: boolean
  isExpanded?: boolean
  onToggleSidebar: () => void
  contextLimit?: number
  onOpenSettings?: () => void
}

function getSelectionRange(visibleIds: string[], anchorId: string, targetId: string) {
  const startIndex = visibleIds.indexOf(anchorId)
  const endIndex = visibleIds.indexOf(targetId)

  if (startIndex === -1 || endIndex === -1) return null

  const from = Math.min(startIndex, endIndex)
  const to = Math.max(startIndex, endIndex)
  return visibleIds.slice(from, to + 1)
}

export function SidePanel({
  onNewSession,
  onSelectSession,
  onCloseMobile,
  selectedSessionId,
  onAddProject,
  isMobile = false,
  isExpanded = true,
  onToggleSidebar,
  contextLimit = 200000,
  onOpenSettings,
}: SidePanelProps) {
  const { t } = useTranslation(['chat', 'common'])
  const { currentDirectory, setCurrentDirectory } = useDirectory()
  // 多服务器订阅模式配置
  const multiServerConfig = useMultiServerStore()
  // 多服务器模式：Git/路径信息跟随「焦点服务器」（焦点缺省 = 活动服务器）
  // servers 快照同时喂给下方 subscribedServerIds 的过滤：WSL 服务器就绪注册
  // （upsert）只更新 serverStore，订阅白名单本身不变，漏了它 memo 会停留在
  // 「服务器还不存在」的旧过滤结果上，侧边栏永远缺 WSL 分组
  const { activeServer, servers: registryServers, getHealth } = useServerStore()
  const catalogServerId = multiServerConfig.enabled
    ? (multiServerConfig.focusedServerId ?? activeServer?.id)
    : undefined
  const { vcsInfo: currentDirectoryVcsInfo, isLoading: isCurrentDirectoryVcsLoading } = useVcsInfo(
    currentDirectory,
    catalogServerId,
  )
  const { sidebarShowChildSessions } = useLayoutStore()
  const subscribedServerIds = useMemo(() => {
    // 白名单精确生效：只展示用户在设置里勾选的服务器（且已注册进 serverStore）
    return multiServerConfig.subscribedServerIds.filter(id => registryServers.some(s => s.id === id))
  }, [multiServerConfig.subscribedServerIds, registryServers])
  // 多服务器列表按复合 key（serverId::sessionId）比较，避免跨服务器同名 session 串高亮
  const multiServerSelectedSessionKey = selectedSessionId
  const [projectsExpanded, setProjectsExpanded] = useState(false)
  const [sidebarTab, setSidebarTab] = useState<'projects' | 'all' | 'active'>('projects')

  // ---- 编辑模式状态 ----
  const [isEditMode, setIsEditMode] = useState(false)
  const [selectedSessionIds, setSelectedSessionIds] = useState<Set<string>>(new Set())
  const [selectedProjectIds, setSelectedProjectIds] = useState<Set<string>>(new Set())
  const sessionSelectionAnchorIdRef = useRef<string | null>(null)
  const projectSelectionAnchorIdRef = useRef<string | null>(null)
  const recentsSelectionRootRef = useRef<HTMLDivElement>(null)
  const projectToggleRef = useRef<HTMLButtonElement>(null)
  const projectsDropdownRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const pendingOpenProjectsRef = useRef(false)
  const pendingFocusSearchRef = useRef(false)
  // 批量删除确认弹窗
  const [batchDeleteSessionConfirm, setBatchDeleteSessionConfirm] = useState(false)
  const [batchRemoveProjectConfirm, setBatchRemoveProjectConfirm] = useState(false)
  const [isBatchDeleting, setIsBatchDeleting] = useState(false)

  const getVisibleSelectionIds = useCallback((kind: 'session' | 'project') => {
    const root = recentsSelectionRootRef.current
    if (!root) return []

    return Array.from(root.querySelectorAll<HTMLElement>(`[data-selection-kind="${kind}"]`))
      .filter(element => element.getClientRects().length > 0)
      .map(element => element.dataset.selectionId)
      .filter((id): id is string => Boolean(id))
  }, [])

  const toggleSessionSelection = useCallback(
    (sessionId: string, options?: { shiftKey?: boolean }) => {
      const anchorId = sessionSelectionAnchorIdRef.current
      const visibleIds = getVisibleSelectionIds('session')

      setSelectedSessionIds(prev => {
        if (options?.shiftKey && anchorId) {
          const range = getSelectionRange(visibleIds, anchorId, sessionId)
          if (range) {
            const next = new Set(prev)
            // 目标已选中 → 整段取消；未选中 → 整段选中
            const shouldSelect = !prev.has(sessionId)
            for (const id of range) {
              if (shouldSelect) next.add(id)
              else next.delete(id)
            }
            return next
          }
        }

        const next = new Set(prev)
        if (next.has(sessionId)) next.delete(sessionId)
        else next.add(sessionId)
        return next
      })
      // Shift 范围操作后仍保留锚点，方便连续扩选/缩选
      if (!(options?.shiftKey && anchorId)) {
        sessionSelectionAnchorIdRef.current = sessionId
      }
    },
    [getVisibleSelectionIds],
  )

  const toggleProjectSelection = useCallback(
    (projectId: string, options?: { shiftKey?: boolean }) => {
      const anchorId = projectSelectionAnchorIdRef.current
      const visibleIds = getVisibleSelectionIds('project')

      setSelectedProjectIds(prev => {
        if (options?.shiftKey && anchorId) {
          const range = getSelectionRange(visibleIds, anchorId, projectId)
          if (range) {
            const next = new Set(prev)
            const shouldSelect = !prev.has(projectId)
            for (const id of range) {
              if (shouldSelect) next.add(id)
              else next.delete(id)
            }
            return next
          }
        }

        const next = new Set(prev)
        if (next.has(projectId)) next.delete(projectId)
        else next.add(projectId)
        return next
      })
      if (!(options?.shiftKey && anchorId)) {
        projectSelectionAnchorIdRef.current = projectId
      }
    },
    [getVisibleSelectionIds],
  )

  const exitEditMode = useCallback(() => {
    setIsEditMode(false)
    setSelectedSessionIds(new Set())
    setSelectedProjectIds(new Set())
    sessionSelectionAnchorIdRef.current = null
    projectSelectionAnchorIdRef.current = null
  }, [])

  const enterEditMode = useCallback(() => {
    setIsEditMode(true)
    sessionSelectionAnchorIdRef.current = null
    projectSelectionAnchorIdRef.current = null
  }, [])

  const showLabels = isExpanded || isMobile
  const newChatShortcut = useKeybindingLabel('newSession')

  useEffect(() => {
    if (showLabels && projectsExpanded) return
    const activeElement = document.activeElement as Node | null
    if (activeElement && projectsDropdownRef.current?.contains(activeElement)) {
      projectToggleRef.current?.focus()
    }
  }, [projectsExpanded, showLabels])

  // 收起态点项目/搜索：展开后再执行打开列表或聚焦输入
  useEffect(() => {
    if (!showLabels) return

    if (pendingOpenProjectsRef.current) {
      pendingOpenProjectsRef.current = false
      setProjectsExpanded(true)
    }

    if (pendingFocusSearchRef.current) {
      pendingFocusSearchRef.current = false
      const frameId = requestAnimationFrame(() => {
        searchInputRef.current?.focus()
      })
      return () => cancelAnimationFrame(frameId)
    }
  }, [showLabels])

  // Active sessions
  const busySessions = useBusySessions()
  const busyCount = useBusyCount()
  useSyncExternalStore(childSessionStore.subscribe, childSessionStore.getVersion, childSessionStore.getVersion)
  // Notification history
  const notifications = useNotifications()
  const unreadNotificationCount = useUnreadNotificationCount()

  // 状态点与设置页同源：直接读目标服务器的健康状态（/api/info），不看 SSE。
  // 目标服务器优先取焦点会话所属服务器——切到别的服务器的会话时也能对上，
  // 不会再去盯 active server 那条不相关的连接。
  const footerServerId = selectedSessionId
    ? splitSessionKey(selectedSessionId).serverId
    : serverStore.getActiveServerId()
  const footerHealth = getHealth(footerServerId)
  const connectionDisplay = healthToConnectionDisplay(footerHealth)

  // 第一次进入时健康状态可能还没查过：补一次，避免一直停在过渡态
  useEffect(() => {
    if (footerHealth) return
    void serverStore.checkHealth(footerServerId).catch(() => {})
  }, [footerHealth, footerServerId])

  const { sessions, search, setSearch, refresh } = useSessionContext()

  const pinnedEntries = useSyncExternalStore(
    pinnedSessionsStore.subscribe,
    pinnedSessionsStore.getSnapshot,
    pinnedSessionsStore.getSnapshot,
  )
  // 缓存通过 API 拉取的 session 数据（sessions 列表中不存在的）
  const [fetchedSessions, setFetchedSessions] = useState<Record<string, ApiSession>>({})
  // 防止 busySessions 等数组引用抖动时 cancel+重拉，导致 /session 风暴
  const inflightSessionIdsRef = useRef(new Set<string>())
  const failedSessionIdsRef = useRef(new Set<string>())

  // 为 active sessions 构建 sessionId -> ApiSession 的查找表
  const sessionLookup = useMemo(() => {
    const map = new Map<string, ApiSession>()
    for (const s of sessions) {
      map.set(s.id, s)
    }
    // fetchedSessions 作为补充（其他项目的 session）
    for (const [id, s] of Object.entries(fetchedSessions)) {
      if (!map.has(id)) {
        map.set(id, s)
      }
    }
    return map
  }, [sessions, fetchedSessions])

  // 活跃 tab 要发现「idle 但后台 shell 在跑」的会话：只给「正在跑的会话」目录
  // 做一次库存水合，其余目录靠全局 shell.created/exited 事件维护。
  //
  // 原来这里会把最近会话索引里出现的所有目录（200 条会话可能横跨几十个项目）
  // 一次性 trackDirectory：每个目录立刻 listShells，之后每 15s 再轮询全部——
  // 等于冷启动就把用户没打开的工作区全开了。当前会话 / 可见会话行的目录
  // 由各自组件按需登记。
  const busyDirectoriesKey = useMemo(() => {
    const dirs = new Set<string>()
    const activeServerId = serverStore.getActiveServerId()
    for (const entry of busySessions) {
      // shell 库存只跟活动服务器（v1 边界），别的服务器的目录登记了也只会拉错数据
      if (splitSessionKey(entry.sessionId).serverId !== activeServerId) continue
      if (entry.directory) dirs.add(entry.directory)
    }
    return [...dirs].sort().join('\n')
  }, [busySessions])
  useEffect(() => {
    if (!busyDirectoriesKey) return
    const untracks = busyDirectoriesKey.split('\n').map(dir => shellInventoryStore.trackDirectory(dir))
    return () => untracks.forEach(untrack => untrack())
  }, [busyDirectoriesKey])

  // 后台 shell 在跑但不在 busy 名单里的会话 → 合成活跃条目（backgroundOnly）。
  // 会话对象必须能从 lookup 解析（否则标题/目录都没有，挂出来也是死行）
  const shellActiveSessionIds = useShellActiveSessionIds()
  const shellActiveEntries = useMemo(() => {
    const busyRawIds = new Set(busySessions.map(entry => splitSessionKey(entry.sessionId).sessionId))
    const entries: ActiveSessionEntry[] = []
    for (const rawId of shellActiveSessionIds) {
      if (busyRawIds.has(rawId)) continue
      const session = sessionLookup.get(rawId)
      if (!session) continue
      entries.push({
        sessionId: makeSessionKey(serverStore.getActiveServerId(), rawId),
        status: { type: 'idle' },
        backgroundOnly: true,
        title: session.title,
        directory: session.location?.directory,
      })
    }
    return entries
  }, [shellActiveSessionIds, busySessions, sessionLookup])

  const mergedBusySessions = useMemo(() => [...busySessions, ...shellActiveEntries], [busySessions, shellActiveEntries])
  const attentionCount = busyCount + shellActiveEntries.length + unreadNotificationCount

  const resolvedPinnedSessions = useMemo(
    () =>
      pinnedEntries
        .map(entry => sessionLookup.get(entry.sessionId))
        .filter((session): session is ApiSession => Boolean(session)),
    [pinnedEntries, sessionLookup],
  )
  // 当前 lookup 里没有的置顶：灰色展示，始终可取消
  const unavailablePinnedEntries = useMemo(
    () => pinnedEntries.filter(entry => !sessionLookup.has(entry.sessionId)),
    [pinnedEntries, sessionLookup],
  )

  // 切服务器时清空跨目录 fetch 缓存，避免串服
  useEffect(() => {
    return serverStore.onServerChange(() => {
      setFetchedSessions({})
      inflightSessionIdsRef.current.clear()
      failedSessionIdsRef.current.clear()
    })
  }, [])

  // 需要补全的 session 集合：用内容 key 稳定，避免 busySessions 数组引用抖动触发重拉
  const missingSessionsKey = useMemo(() => {
    const byId = new Map<string, { sessionId: string; directory?: string; pinned?: boolean }>()
    const add = (sessionId: string, directory?: string, pinned?: boolean) => {
      if (sessionLookup.has(sessionId)) return
      const existing = byId.get(sessionId)
      if (existing) {
        byId.set(sessionId, {
          sessionId,
          directory: existing.directory || directory,
          pinned: existing.pinned || pinned,
        })
        return
      }
      byId.set(sessionId, { sessionId, directory, pinned })
    }

    for (const entry of busySessions) add(entry.sessionId, entry.directory)
    for (const entry of notifications) add(entry.sessionId, entry.directory)
    for (const entry of pinnedEntries) add(entry.sessionId, entry.directory, true)
    if (selectedSessionId) add(selectedSessionId, currentDirectory || undefined)

    return Array.from(byId.values())
      .map(e => `${e.sessionId}\0${e.directory ?? ''}\0${e.pinned ? '1' : '0'}`)
      .sort()
      .join('|')
  }, [busySessions, notifications, pinnedEntries, sessionLookup, selectedSessionId, currentDirectory])

  // 异步拉取不在 lookup 中的 active/notification/pinned/selected session
  useEffect(() => {
    const neededIds = new Set<string>()
    const missing: Array<{ sessionId: string; directory?: string; pinned?: boolean }> = []

    if (missingSessionsKey) {
      for (const token of missingSessionsKey.split('|')) {
        const [sessionId, directory, pinned] = token.split('\0')
        if (!sessionId) continue
        neededIds.add(sessionId)
        if (sessionLookup.has(sessionId)) continue
        if (inflightSessionIdsRef.current.has(sessionId)) continue
        if (failedSessionIdsRef.current.has(sessionId)) continue
        missing.push({
          sessionId,
          directory: directory || undefined,
          pinned: pinned === '1',
        })
      }
    }

    // 不再需要的失败记录清掉，session 再次出现时允许重试
    for (const sessionId of [...failedSessionIdsRef.current]) {
      if (!neededIds.has(sessionId)) failedSessionIdsRef.current.delete(sessionId)
    }

    if (missing.length === 0) return

    for (const entry of missing) {
      inflightSessionIdsRef.current.add(entry.sessionId)
    }

    void Promise.allSettled(
      missing.map(async entry => {
        try {
          const session = await getSession(entry.sessionId, entry.directory)
          inflightSessionIdsRef.current.delete(entry.sessionId)
          setFetchedSessions(prev => (prev[session.id] ? prev : { ...prev, [session.id]: session }))
          if (entry.pinned) {
            pinnedSessionsStore.update(session.id, {
              directory: session.location?.directory || entry.directory,
              title: session.title || session.id.slice(0, 12) + '...',
            })
          }
        } catch {
          inflightSessionIdsRef.current.delete(entry.sessionId)
          // 失败只记一次，避免 SSE/busy 抖动时无限重试 /session
          failedSessionIdsRef.current.add(entry.sessionId)
        }
      }),
    )
  }, [missingSessionsKey, sessionLookup])

  // ---- 子 session 展示数据 ----
  const rootSessionIds = useMemo(() => new Set(sessions.map(s => s.id)), [sessions])

  const findParentId = useCallback(
    (id: string) => {
      // 输入可能是复合 key（serverId::sessionId）或原始 id；返回「原始 parentID」
      // （sessions/sessionLookup 以原始 id 存；childSessionStore 以复合 key 存）
      const { serverId, sessionId } = splitSessionKey(id)
      const s = sessionLookup.get(sessionId)
      if (s?.parentID) return s.parentID
      const childInfo = childSessionStore.getSessionInfo(id.includes('::') ? id : makeSessionKey(serverId, id))
      return childInfo ? splitSessionKey(childInfo.parentID).sessionId : undefined
    },
    [sessionLookup],
  )

  // 开关开 → 拉 /children 全量：选中的 root 或选中子 session 时保持其父展开
  const expandedChildSessionIds = useMemo(() => {
    if (search || !sidebarShowChildSessions || !selectedSessionId) return undefined
    if (multiServerConfig.enabled) {
      // 多服务器模式：选中 session 属于任意服务器，直接用全服务器的 childSessionStore 判断
      if (childSessionStore.getChildSessionIds(selectedSessionId).length > 0) {
        return new Set([splitSessionKey(selectedSessionId).sessionId])
      }
      const pid = findParentId(selectedSessionId)
      if (pid) return new Set([pid])
      return undefined
    }
    const selectedRaw = splitSessionKey(selectedSessionId).sessionId
    if (rootSessionIds.has(selectedRaw)) return new Set([selectedRaw])
    const pid = findParentId(selectedSessionId)
    if (pid && rootSessionIds.has(pid)) return new Set([pid])
    return undefined
  }, [search, sidebarShowChildSessions, selectedSessionId, rootSessionIds, findParentId, multiServerConfig.enabled])

  // 开关关 → 只挂活跃的 + 选中的子 session
  const inlineChildSessions = useMemo(() => {
    if (search) return undefined
    const map = new Map<string, ApiSession[]>()
    const add = (parentId: string, session: ApiSession) => {
      if (expandedChildSessionIds?.has(parentId)) return
      let arr = map.get(parentId)
      if (!arr) {
        arr = []
        map.set(parentId, arr)
      }
      if (!arr.some(s => s.id === session.id)) arr.push(session)
    }
    for (const entry of busySessions) {
      const pid = findParentId(entry.sessionId)
      // 单服务器：父必须在当前列表（rootSessionIds）；多服务器：父在各自服务器列表，放宽
      const pidOk = multiServerConfig.enabled ? !!pid : pid ? rootSessionIds.has(pid) : false
      if (pid && pidOk) {
        const rawId = splitSessionKey(entry.sessionId).sessionId
        // sessionLookup 只含 active 服务器会话；其他服务器的子 session 用 entry 构造
        const s =
          sessionLookup.get(rawId) ??
          (entry.title || entry.directory
            ? createSessionPlaceholder({ id: rawId, title: entry.title, directory: entry.directory })
            : undefined)
        if (s) add(pid, s)
      }
    }
    if (
      !sidebarShowChildSessions &&
      selectedSessionId &&
      !rootSessionIds.has(splitSessionKey(selectedSessionId).sessionId)
    ) {
      const pid = findParentId(selectedSessionId)
      if (pid && rootSessionIds.has(pid)) {
        const s = sessionLookup.get(splitSessionKey(selectedSessionId).sessionId)
        if (s) add(pid, s)
      }
    }
    return map.size > 0 ? map : undefined
  }, [
    search,
    busySessions,
    selectedSessionId,
    sidebarShowChildSessions,
    rootSessionIds,
    expandedChildSessionIds,
    sessionLookup,
    findParentId,
    multiServerConfig.enabled,
  ])

  const activeSessionTree = useMemo(
    () => buildActiveSessionTree(mergedBusySessions, findParentId),
    [mergedBusySessions, findParentId],
  )

  // 项目选择器 / 当前项目：项目是 v2 实体，不再用目录字符串当身份
  const selectorServerId = multiServerConfig.enabled
    ? multiServerStore.getFocusedServerId()
    : serverStore.getActiveServerId()
  const { projects: selectorProjects } = useProjects(selectorServerId)

  // 当前项目：按目录（含子目录 / worktree）匹配最近的挂载点
  const currentProjectNode = useMemo<ProjectNode | undefined>(() => {
    if (!currentDirectory) return undefined
    const normalized = normalizeToForwardSlash(currentDirectory)
    const contains = (root: string) => {
      const base = normalizeToForwardSlash(root).replace(/\/+$/, '')
      return normalized === base || normalized.startsWith(`${base}/`)
    }
    return [...selectorProjects]
      .filter(node => contains(node.directory))
      .sort((a, b) => b.directory.length - a.directory.length)[0]
  }, [currentDirectory, selectorProjects])

  const currentProjectBranch = currentDirectoryVcsInfo?.branch?.current
  const currentProjectLabel = useMemo(() => {
    const base = currentProjectNode?.name ?? t('sidebar.noProject', { defaultValue: '未选择项目' })
    if (!currentProjectNode) return base
    const branch = currentProjectBranch ?? (isCurrentDirectoryVcsLoading ? '...' : undefined)
    return branch ? `${base} · ${branch}` : base
  }, [currentProjectNode, currentProjectBranch, isCurrentDirectoryVcsLoading, t])

  const handleSelectProject = useCallback(
    (node: ProjectNode) => {
      if (multiServerStore.isEnabled()) multiServerStore.setFocusedServerId(node.serverId)
      setCurrentDirectory(node.directory)
      setProjectsExpanded(false)
    },
    [setCurrentDirectory],
  )

  const handleNewSessionInProject = useCallback(
    (node: ProjectNode) => {
      if (multiServerStore.isEnabled()) multiServerStore.setFocusedServerId(node.serverId)
      setCurrentDirectory(node.directory)
      onNewSession()
    },
    [onNewSession, setCurrentDirectory],
  )

  // 所有会话列表共用：serverId 由调用方附加（多服务器），单服务器缺省走活动服务器
  const handleSelectAnySession = useCallback(
    (session: ApiSession & { serverId?: string }) => {
      onSelectSession(session)
      if (window.innerWidth < 768 && onCloseMobile) {
        onCloseMobile()
      }
    },
    [onSelectSession, onCloseMobile],
  )

  // Active tab 专用：跨目录的 session 需要确保目录在项目列表中
  // 多服务器模式：活跃 session 按服务器分组（组内保留父子结构）
  const activeServerGroups = useMemo(() => {
    if (!multiServerConfig.enabled) return [] as Array<{ serverId: string; roots: (typeof busySessions)[number][] }>
    const map = new Map<string, (typeof busySessions)[number][]>()
    for (const entry of activeSessionTree.rootEntries) {
      const serverId = splitSessionKey(entry.sessionId).serverId
      const list = map.get(serverId) ?? []
      list.push(entry)
      map.set(serverId, list)
    }
    return Array.from(map.entries()).map(([serverId, roots]) => ({ serverId, roots }))
  }, [multiServerConfig.enabled, activeSessionTree.rootEntries])

  const renderActiveSessionNode = useCallback(
    function renderActiveSessionNode(entry: (typeof busySessions)[number], level = 0): ReactNode {
      // entry.sessionId 是复合 key（serverId::sessionId），解析出服务器与原始 id
      const { serverId, sessionId } = splitSessionKey(entry.sessionId)
      const resolvedSession =
        sessionLookup.get(sessionId) ??
        (entry.title || entry.directory
          ? createSessionPlaceholder({ id: sessionId, title: entry.title, directory: entry.directory })
          : undefined)
      // childrenByParent 以原始 id 为 key（buildActiveSessionTree 统一）
      const childEntries = activeSessionTree.childrenByParent.get(sessionId) ?? []

      return (
        <div key={entry.sessionId} style={level > 0 ? { marginLeft: level * 12 } : undefined}>
          <ActiveSessionItem
            entry={entry}
            resolvedSession={resolvedSession}
            isSelected={entry.sessionId === selectedSessionId}
            onSelect={session => handleSelectAnySession({ ...session, serverId } as ApiSession & { serverId?: string })}
          />
          {/* 活跃列表也挂后台 shell（resolvedSession 带 location.directory，数据按目录取） */}
          {resolvedSession && <SessionShellsSlot parentSession={resolvedSession} serverId={serverId} />}
          {childEntries.map(childEntry => renderActiveSessionNode(childEntry, level + 1))}
        </div>
      )
    },
    [activeSessionTree.childrenByParent, handleSelectAnySession, selectedSessionId, sessionLookup],
  )

  const handleRenameFolderSession = useCallback(
    async (session: ApiSession, newTitle: string) => {
      try {
        await updateSession(session.id, { title: newTitle }, session.location?.directory)
        pinnedSessionsStore.update(session.id, { title: newTitle })
        if (!currentDirectory || isSameDirectory(currentDirectory, session.location?.directory)) {
          await refresh()
        }
      } catch (e) {
        uiErrorHandler('rename session', e)
      }
    },
    [currentDirectory, refresh],
  )

  const handleDeleteFolderSession = useCallback(
    async (session: ApiSession) => {
      await apiDeleteSession(session.id, session.location?.directory)
      pinnedSessionsStore.unpin(session.id)

      if (!currentDirectory || isSameDirectory(currentDirectory, session.location?.directory)) {
        await refresh()
      }

      if (selectedSessionId === session.id) {
        onNewSession()
      }
    },
    [currentDirectory, onNewSession, refresh, selectedSessionId],
  )

  // ---- 批量删除 session ----
  const handleBatchDeleteSessions = useCallback(async () => {
    if (selectedSessionIds.size === 0) return
    setIsBatchDeleting(true)

    const needSwitchSession = selectedSessionId && selectedSessionIds.has(selectedSessionId)

    // 文件夹模式下可能跨目录，需要按 session 逐个调用
    // 普通模式下也用 sessionLookup 获取目录信息
    const ids = Array.from(selectedSessionIds)
    await Promise.allSettled(
      ids.map(async id => {
        try {
          const s = sessionLookup.get(id)
          if (s) {
            await apiDeleteSession(id, s.location?.directory)
          } else {
            await apiDeleteSession(id, currentDirectory)
          }
          pinnedSessionsStore.unpin(id)
        } catch (e) {
          uiErrorHandler('batch delete session', e)
        }
      }),
    )

    await refresh()
    setSelectedSessionIds(new Set())
    sessionSelectionAnchorIdRef.current = null
    setBatchDeleteSessionConfirm(false)
    setIsBatchDeleting(false)

    if (needSwitchSession) {
      onNewSession()
    }
  }, [selectedSessionIds, selectedSessionId, sessionLookup, currentDirectory, refresh, onNewSession])

  // ---- 批量移除项目（本地隐藏；服务端项目与会话保留） ----
  const handleBatchRemoveProjects = useCallback(() => {
    if (selectedProjectIds.size === 0) return
    for (const projectId of selectedProjectIds) {
      projectsStore.hide(selectorServerId, projectId)
    }
    setSelectedProjectIds(new Set())
    projectSelectionAnchorIdRef.current = null
    setBatchRemoveProjectConfirm(false)
  }, [selectedProjectIds, selectorServerId])

  useEffect(() => {
    let frameId: number | null = null

    if (!isExpanded) {
      frameId = requestAnimationFrame(() => {
        setProjectsExpanded(false)
      })
    }

    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId)
    }
  }, [isExpanded])

  // 统一的结构，通过 CSS 控制显示/隐藏
  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ===== Header ===== */}
      <div className="mobile-safe-topbar-14 shrink-0 flex items-center">
        {/* Logo 区域 - 展开时显示 */}
        <div
          className="overflow-hidden transition-[width,padding,opacity] duration-300 ease-out"
          style={{
            width: showLabels ? 'auto' : 0,
            paddingLeft: showLabels ? 16 : 0,
            opacity: showLabels ? 1 : 0,
          }}
        >
          <a href="/" className="flex items-center whitespace-nowrap">
            <span className="text-[length:var(--fs-heading-3)] font-semibold text-text-100 tracking-tight">
              {t('header.openCode')}
            </span>
          </a>
        </div>

        {!isMobile && (
          <div
            className="flex-1 flex items-center transition-all duration-300 ease-out"
            style={{ justifyContent: showLabels ? 'flex-end' : 'center', paddingRight: showLabels ? 8 : 0 }}
          >
            <button
              onClick={onToggleSidebar}
              aria-label={isExpanded ? t('sidebar.collapseSidebar') : t('sidebar.expandSidebar')}
              className="h-8 w-8 flex items-center justify-center rounded-lg text-text-300 hover:text-text-100 hover:bg-bg-200 active:scale-[0.98] transition-all duration-200"
            >
              <SidebarIcon size={16} />
            </button>
          </div>
        )}
      </div>

      {/* ===== Navigation - 图标位置固定；间距与 Header 面板按钮对齐 ===== */}
      <div className="flex flex-col gap-0.5 mx-2 -mt-2.5">
        {/* 新建会话：目标固定在「当前项目」，没有项目上下文时禁用 */}
        <button
          type="button"
          onClick={() => {
            if (!currentProjectNode) {
              setProjectsExpanded(true)
              return
            }
            onNewSession()
          }}
          disabled={!currentProjectNode}
          aria-label={
            currentProjectNode
              ? t('sidebar.newSessionInProject', {
                  name: currentProjectNode.name,
                  defaultValue: '在 {{name}} 新建会话',
                })
              : t('sidebar.pickProjectFirst', { defaultValue: '先选择一个项目' })
          }
          className={`h-8 flex items-center rounded-lg transition-all duration-300 group overflow-hidden ${
            currentProjectNode
              ? 'text-text-300 hover:text-text-100 hover:bg-bg-200 active:scale-[0.98]'
              : 'text-text-400/60 cursor-default'
          }`}
          style={{
            width: showLabels ? '100%' : 32,
            paddingLeft: 6,
            paddingRight: 6,
          }}
          title={
            currentProjectNode
              ? t('sidebar.newSessionInProject', {
                  name: currentProjectNode.name,
                  defaultValue: '在 {{name}} 新建会话',
                })
              : t('sidebar.pickProjectFirst', { defaultValue: '先选择一个项目' })
          }
        >
          <span className="size-5 flex items-center justify-center shrink-0">
            <NewChatIcon size={16} />
          </span>
          <span
            className="ml-2 min-w-0 truncate text-[length:var(--fs-base)] whitespace-nowrap transition-opacity duration-300"
            style={{ opacity: showLabels ? 1 : 0 }}
          >
            {currentProjectNode
              ? t('sidebar.newSessionInProject', {
                  name: currentProjectNode.name,
                  defaultValue: '在 {{name}} 新建会话',
                })
              : t('sidebar.pickProjectFirst', { defaultValue: '先选择一个项目' })}
          </span>
          <span
            className="ml-auto shrink-0 text-[length:var(--fs-xxs)] text-text-500 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap"
            style={{ opacity: showLabels && currentProjectNode ? undefined : 0 }}
          >
            {newChatShortcut}
          </span>
        </button>

        {/* Project Selector - 收起时仅图标，点击展开侧栏并打开列表 */}
        <button
          ref={projectToggleRef}
          type="button"
          onClick={() => {
            if (!showLabels) {
              pendingOpenProjectsRef.current = true
              onToggleSidebar()
              return
            }
            setProjectsExpanded(!projectsExpanded)
          }}
          aria-expanded={showLabels ? projectsExpanded : false}
          aria-label={currentProjectLabel}
          className={`h-8 flex items-center rounded-lg active:scale-[0.98] transition-all duration-300 overflow-hidden ${
            projectsExpanded && showLabels
              ? 'bg-bg-200 text-text-100'
              : 'text-text-300 hover:text-text-100 hover:bg-bg-200'
          }`}
          style={{
            width: showLabels ? '100%' : 32,
            paddingLeft: 6,
            paddingRight: 6,
          }}
          title={currentProjectLabel}
        >
          <span className="size-5 flex items-center justify-center shrink-0">
            {currentProjectNode && currentProjectNode.vcs !== 'git' ? (
              <GlobeIcon size={16} className="text-accent-main-100" />
            ) : (
              <FolderIcon size={16} />
            )}
          </span>
          <div
            className="ml-2 min-w-0 flex-1 text-left text-[length:var(--fs-base)] transition-opacity duration-300"
            style={{ opacity: showLabels ? 1 : 0 }}
          >
            <div
              className="block overflow-hidden whitespace-nowrap text-left"
              style={{
                WebkitMaskImage: 'linear-gradient(to right, black 82%, transparent 100%)',
                maskImage: 'linear-gradient(to right, black 82%, transparent 100%)',
              }}
            >
              {currentProjectLabel}
            </div>
          </div>
          <ChevronDownIcon
            size={14}
            className={`ml-auto text-text-400 transition-all duration-200 shrink-0 ${
              projectsExpanded && showLabels ? '' : '-rotate-90'
            }`}
            style={{ opacity: showLabels ? 1 : 0 }}
          />
        </button>

        {/* Projects Dropdown */}
        <div
          ref={projectsDropdownRef}
          className="overflow-hidden transition-[max-height,opacity,margin] duration-300 ease-out"
          style={{
            maxHeight: showLabels && projectsExpanded ? 304 : 0,
            opacity: showLabels && projectsExpanded ? 1 : 0,
            marginTop: showLabels && projectsExpanded ? 4 : 0,
            visibility: showLabels && projectsExpanded ? 'visible' : 'hidden',
            pointerEvents: showLabels && projectsExpanded ? 'auto' : 'none',
          }}
          aria-hidden={!showLabels || !projectsExpanded}
        >
          <div className="rounded-lg border border-border-200/60 glass-alt shadow-sm overflow-hidden">
            <div className="max-h-64 overflow-y-auto custom-scrollbar p-1">
              {selectorProjects.length === 0 ? (
                <div className="px-2 py-3 text-center text-[length:var(--fs-xs)] text-text-400/70">
                  {t('sidebar.noProjects', { defaultValue: '还没有项目' })}
                </div>
              ) : (
                selectorProjects.map(node => {
                  const isActive = currentProjectNode?.key === node.key
                  return (
                    <button
                      key={node.key}
                      type="button"
                      onClick={() => handleSelectProject(node)}
                      aria-current={isActive ? 'true' : undefined}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left transition-colors ${
                        isActive ? 'bg-bg-200/60 text-text-100' : 'text-text-300 hover:text-text-100 hover:bg-bg-200/50'
                      }`}
                      title={node.directory}
                    >
                      <span className="w-5 h-5 flex items-center justify-center shrink-0">
                        {node.vcs === 'git' ? (
                          <FolderIcon size={14} />
                        ) : (
                          <GlobeIcon size={14} className="text-accent-main-100" />
                        )}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block truncate text-[length:var(--fs-sm)]">{node.name}</span>
                        <span className="block truncate font-mono text-[length:var(--fs-xxs)] text-text-400 opacity-70">
                          {getParentPath(node.directory)}
                        </span>
                      </span>
                    </button>
                  )
                })
              )}
            </div>
            <div className="relative p-1 pt-1.5">
              <div className="pointer-events-none absolute inset-x-3 top-0 h-px bg-border-200/30" />
              {/* 多服务器模式：当前「焦点服务器」— 与项目项同款样式（图标位=状态点） */}
              {multiServerConfig.enabled && subscribedServerIds.length > 0 && (
                <div className="group mb-1 flex w-full items-center gap-2 rounded-md bg-bg-200/40 px-2 py-1.5">
                  <span className="relative w-5 h-5 flex items-center justify-center shrink-0">
                    <span className="h-2 w-2 rounded-full bg-success-100" />
                  </span>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="text-left text-[length:var(--fs-sm)] text-text-200 truncate">
                      {serverStore.getServer(multiServerStore.getFocusedServerId())?.name ??
                        multiServerStore.getFocusedServerId()}
                    </div>
                    <div className="text-[length:var(--fs-xxs)] text-text-400 truncate opacity-70">
                      {t('sidebar.focusServerHint', {
                        defaultValue: '焦点服务器 · 点击列表中服务器节点切换',
                      })}
                    </div>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={onAddProject}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[length:var(--fs-sm)] text-text-300 hover:text-text-100 hover:bg-bg-200/50 transition-colors"
              >
                <PlusIcon size={14} />
                {t('sidebar.addProject')}
              </button>
            </div>
          </div>
        </div>

        {/* Search — 与上方导航同列 gap-0.5；收起时图标，展开时输入框 */}
        {showLabels ? (
          <div className="relative w-full">
            <span className="pointer-events-none absolute left-[6px] top-1/2 -translate-y-1/2 size-5 flex items-center justify-center text-text-300">
              <SearchIcon size={16} />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              name="sidebar-chat-search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('sidebar.searchChats')}
              aria-label={t('sidebar.searchChats')}
              autoComplete="off"
              spellCheck={false}
              className="h-8 w-full appearance-none rounded-lg border-0 bg-transparent pl-[34px] pr-[26px] text-[length:var(--fs-base)] text-text-100 shadow-none outline-none ring-0 placeholder:text-text-300 transition-shadow focus-visible:ring-1 focus-visible:ring-accent-main-100/30"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-[6px] top-1/2 flex size-[14px] -translate-y-1/2 items-center justify-center text-text-400 hover:text-text-100"
                aria-label={t('sidebar.clearSearch')}
              >
                <CloseIcon size={14} />
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              pendingFocusSearchRef.current = true
              onToggleSidebar()
            }}
            aria-label={t('sidebar.searchChats')}
            className="h-8 flex items-center rounded-lg text-text-300 hover:text-text-100 hover:bg-bg-200 active:scale-[0.98] transition-all duration-300 overflow-hidden"
            style={{ width: 32, paddingLeft: 6, paddingRight: 6 }}
            title={t('sidebar.searchChats')}
          >
            <span className="size-5 flex items-center justify-center shrink-0">
              <SearchIcon size={16} />
            </span>
          </button>
        )}
      </div>

      {/* ===== Main Content ===== */}
      <div
        className="flex-1 flex flex-col min-h-0 overflow-hidden transition-opacity duration-300 ease-out"
        style={{
          opacity: showLabels ? 1 : 0,
          visibility: showLabels ? 'visible' : 'hidden',
        }}
      >
        {/* Tab Bar: Recents / Active */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex items-center mx-2 gap-1 shrink-0">
            {isEditMode && sidebarTab !== 'active' ? (
              <>
                {/* 与 tab 同字号字重，左侧文案变成状态提示 */}
                <span className="pl-[6px] pr-2 py-1.5 text-[length:var(--fs-xxs)] font-semibold uppercase tracking-wider text-text-100 min-w-0 truncate">
                  {selectedSessionIds.size === 0 && selectedProjectIds.size === 0
                    ? t('sidebar.selectItems')
                    : selectedSessionIds.size > 0 && selectedProjectIds.size > 0
                      ? t('sidebar.selectedMixed', {
                          sessions: selectedSessionIds.size,
                          projects: selectedProjectIds.size,
                        })
                      : selectedSessionIds.size > 0
                        ? t('sidebar.selectedSessions', { count: selectedSessionIds.size })
                        : t('sidebar.selectedProjects', { count: selectedProjectIds.size })}
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  {selectedSessionIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setBatchDeleteSessionConfirm(true)}
                      className="p-1.5 rounded-md text-text-500 hover:text-danger-100 hover:bg-danger-100/10 active:bg-danger-100/15 transition-colors duration-150"
                      title={t('sidebar.deleteSessionsWithCount', { count: selectedSessionIds.size })}
                      aria-label={t('sidebar.deleteSessionsWithCount', { count: selectedSessionIds.size })}
                    >
                      <TrashIcon size={14} />
                    </button>
                  )}
                  {selectedProjectIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setBatchRemoveProjectConfirm(true)}
                      className="p-1.5 rounded-md text-text-500 hover:text-warning-100 hover:bg-warning-100/10 active:bg-warning-100/15 transition-colors duration-150"
                      title={t('sidebar.removeProjectsWithCount', { count: selectedProjectIds.size })}
                      aria-label={t('sidebar.removeProjectsWithCount', { count: selectedProjectIds.size })}
                    >
                      <FolderMinusIcon size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={exitEditMode}
                    aria-label={t('sidebar.doneManaging')}
                    aria-pressed
                    className="p-1.5 rounded-md text-text-500 hover:text-text-100 hover:bg-bg-300 active:bg-bg-300 transition-colors duration-150"
                    title={t('sidebar.doneManaging')}
                  >
                    <CheckIcon size={14} />
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSidebarTab('projects')
                    if (sidebarTab !== 'projects') exitEditMode()
                  }}
                  className={`pl-[6px] pr-2 py-1.5 text-[length:var(--fs-xxs)] font-semibold uppercase tracking-wider transition-colors duration-150 ${
                    sidebarTab === 'projects' ? 'text-text-100' : 'text-text-500 hover:text-text-300'
                  }`}
                >
                  {t('sidebar.projects', { defaultValue: '项目' })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSidebarTab('all')
                    if (sidebarTab !== 'all') exitEditMode()
                  }}
                  className={`pl-[6px] pr-2 py-1.5 text-[length:var(--fs-xxs)] font-semibold uppercase tracking-wider transition-colors duration-150 ${
                    sidebarTab === 'all' ? 'text-text-100' : 'text-text-500 hover:text-text-300'
                  }`}
                >
                  {t('sidebar.allSessions', { defaultValue: '全部会话' })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSidebarTab('active')
                    exitEditMode()
                  }}
                  className={`pl-[6px] pr-2 py-1.5 text-[length:var(--fs-xxs)] font-semibold uppercase tracking-wider transition-colors duration-150 flex items-center gap-1 ${
                    sidebarTab === 'active' ? 'text-text-100' : 'text-text-500 hover:text-text-300'
                  }`}
                >
                  <span className="inline-flex h-4 items-center leading-none">{t('sidebar.active')}</span>
                  {attentionCount > 0 && (
                    <span
                      className={`inline-flex h-[15px] min-w-[15px] shrink-0 items-center justify-center self-center rounded-full px-1 text-[length:var(--fs-xxs)] font-medium leading-none transition-colors ${
                        unreadNotificationCount > 0
                          ? 'bg-accent-main-100/10 text-accent-main-100'
                          : 'bg-success-100/10 text-success-100'
                      }`}
                    >
                      {attentionCount}
                    </span>
                  )}
                </button>
                {sidebarTab !== 'active' && (
                  <button
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={enterEditMode}
                    aria-label={t('sidebar.manageSessions')}
                    className="ml-auto p-1 rounded-md text-text-500 hover:text-text-300 hover:bg-bg-200/50 transition-colors duration-150"
                    title={t('sidebar.manageSessions')}
                  >
                    <ListFilterIcon size={14} />
                  </button>
                )}
              </>
            )}
          </div>

          {/* 项目 / 全部会话 */}
          {(sidebarTab === 'projects' || sidebarTab === 'all') && (
            <div
              ref={recentsSelectionRootRef}
              className={`flex-1 overflow-y-auto custom-scrollbar ${isEditMode ? 'select-none' : ''}`}
            >
              {search ? (
                <SearchResults
                  search={search}
                  selectedSessionId={multiServerSelectedSessionKey}
                  onSelectSession={handleSelectAnySession}
                />
              ) : multiServerConfig.enabled && subscribedServerIds.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-[length:var(--fs-xs)] text-text-400/70">
                  <span>{t('sidebar.noSubscribedServers', { defaultValue: 'No servers subscribed yet.' })}</span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="rounded-md px-2 py-1 text-[length:var(--fs-xs)] text-accent-main-100 hover:bg-accent-main-100/10 transition-colors"
                  >
                    {t('sidebar.openServerSettings', { defaultValue: 'Open Server Settings' })}
                  </button>
                </div>
              ) : (
                <ProjectsPane
                  mode={sidebarTab}
                  serverIds={multiServerConfig.enabled ? subscribedServerIds : [serverStore.getActiveServerId()]}
                  multiServer={multiServerConfig.enabled}
                  selectedSessionId={multiServerSelectedSessionKey}
                  currentDirectory={currentDirectory}
                  focusedServerId={
                    multiServerConfig.enabled
                      ? (multiServerConfig.focusedServerId ?? serverStore.getActiveServerId())
                      : serverStore.getActiveServerId()
                  }
                  onSelectProject={handleSelectProject}
                  onNewSessionInProject={handleNewSessionInProject}
                  onOpenProjectDialog={onAddProject}
                  pinnedSessions={multiServerConfig.enabled ? undefined : resolvedPinnedSessions}
                  unavailablePinnedEntries={unavailablePinnedEntries}
                  onSelectSession={handleSelectAnySession}
                  onRenameSession={handleRenameFolderSession}
                  onDeleteSession={handleDeleteFolderSession}
                  expandedChildSessionIds={expandedChildSessionIds}
                  inlineChildSessions={inlineChildSessions}
                  onSelectChildSession={handleSelectAnySession}
                  isEditMode={isEditMode}
                  selectedSessionIds={selectedSessionIds}
                  selectedProjectIds={selectedProjectIds}
                  onToggleSessionSelection={toggleSessionSelection}
                  onToggleProjectSelection={toggleProjectSelection}
                />
              )}
            </div>
          )}

          {/* Active Sessions Tab */}
          {sidebarTab === 'active' && (
            <div className="flex-1 overflow-y-auto custom-scrollbar px-2 pb-3">
              {mergedBusySessions.length === 0 && notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-text-400 opacity-60">
                  <p className="text-[length:var(--fs-sm)]">{t('sidebar.noActiveSessions')}</p>
                </div>
              ) : multiServerConfig.enabled && activeServerGroups.length > 0 ? (
                <div className="mt-1 space-y-2">
                  {/* 多服务器模式：活跃 session 按服务器分组 */}
                  {activeServerGroups.map(({ serverId, roots }) => (
                    <div key={serverId}>
                      <div className="px-[6px] pt-0.5 pb-1 text-[length:var(--fs-xxs)] font-medium uppercase tracking-wider text-text-400">
                        {serverStore.getServer(serverId)?.name ?? serverId}
                      </div>
                      <div className="space-y-0.5">{roots.map(entry => renderActiveSessionNode(entry))}</div>
                    </div>
                  ))}

                  {/* Divider + actions between busy and notifications */}
                  {notifications.length > 0 && (
                    <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-border-200/30">
                      <span className="text-[length:var(--fs-xxs)] font-medium text-text-400 uppercase tracking-wider pl-[6px]">
                        {t('sidebar.notifications')}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {notifications.some((n: NotificationEntry) => !n.read) && (
                          <button
                            className="text-[length:var(--fs-xxs)] text-text-400 hover:text-text-200 px-1.5 py-0.5 rounded-md hover:bg-bg-200 transition-all duration-150 active:scale-95"
                            onClick={() => notificationStore.markAllRead()}
                          >
                            {t('sidebar.readAll')}
                          </button>
                        )}
                        <button
                          className="text-[length:var(--fs-xxs)] text-text-400 hover:text-text-200 px-1.5 py-0.5 rounded-md hover:bg-bg-200 transition-all duration-150 active:scale-95"
                          onClick={() => notificationStore.clearAll()}
                        >
                          {t('common:clear')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Notification history */}
                  {notifications.map((entry: NotificationEntry) => {
                    const { serverId, sessionId } = splitSessionKey(entry.sessionId)
                    const resolvedSession = sessionLookup.get(sessionId)
                    return (
                      <NotificationItem
                        key={entry.id}
                        entry={entry}
                        resolvedSession={resolvedSession}
                        onSelect={session =>
                          handleSelectAnySession({ ...session, serverId } as ApiSession & { serverId?: string })
                        }
                      />
                    )
                  })}
                </div>
              ) : (
                <div className="mt-1 space-y-0.5">
                  {/* Busy sessions — 子 session 挂在父下面 */}
                  {activeSessionTree.rootEntries.map(entry => renderActiveSessionNode(entry))}

                  {/* Divider + actions between busy and notifications */}
                  {notifications.length > 0 && (
                    <div
                      className={`flex items-center justify-between gap-2 ${mergedBusySessions.length > 0 ? 'mt-2 pt-2 border-t border-border-200/30' : ''}`}
                    >
                      <span className="text-[length:var(--fs-xxs)] font-medium text-text-400 uppercase tracking-wider pl-[6px]">
                        {t('sidebar.notifications')}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {notifications.some((n: NotificationEntry) => !n.read) && (
                          <button
                            className="text-[length:var(--fs-xxs)] text-text-400 hover:text-text-200 px-1.5 py-0.5 rounded-md hover:bg-bg-200 transition-all duration-150 active:scale-95"
                            onClick={() => notificationStore.markAllRead()}
                          >
                            {t('sidebar.readAll')}
                          </button>
                        )}
                        <button
                          className="text-[length:var(--fs-xxs)] text-text-400 hover:text-text-200 px-1.5 py-0.5 rounded-md hover:bg-bg-200 transition-all duration-150 active:scale-95"
                          onClick={() => notificationStore.clearAll()}
                        >
                          {t('common:clear')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Notification history */}
                  {notifications.map((entry: NotificationEntry) => {
                    const { serverId, sessionId } = splitSessionKey(entry.sessionId)
                    const resolvedSession = sessionLookup.get(sessionId)
                    return (
                      <NotificationItem
                        key={entry.id}
                        entry={entry}
                        resolvedSession={resolvedSession}
                        onSelect={session =>
                          handleSelectAnySession({ ...session, serverId } as ApiSession & { serverId?: string })
                        }
                      />
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Spacer for collapsed */}
      {!showLabels && <div className="flex-1" />}

      {/* ===== Footer ===== */}
      <SidebarFooter
        showLabels={showLabels}
        connectionState={connectionDisplay}
        contextLimit={contextLimit}
        onOpenSettings={onOpenSettings}
      />

      {/* 批量删除会话确认弹窗 */}
      <ConfirmDialog
        isOpen={batchDeleteSessionConfirm}
        onClose={() => setBatchDeleteSessionConfirm(false)}
        onConfirm={handleBatchDeleteSessions}
        title={t('sidebar.batchDeleteSessions', { count: selectedSessionIds.size })}
        description={
          <>
            {t('sidebar.batchDeleteSessionsConfirm', { count: selectedSessionIds.size })}
            {selectedSessionId && selectedSessionIds.has(selectedSessionId) && (
              <div className="mt-2 text-[length:var(--fs-sm)] text-warning-100">
                {t('sidebar.batchDeleteIncludesCurrent')}
              </div>
            )}
          </>
        }
        confirmText={t('common:delete')}
        variant="danger"
        isLoading={isBatchDeleting}
      />

      {/* 批量移除项目确认弹窗 */}
      <ConfirmDialog
        isOpen={batchRemoveProjectConfirm}
        onClose={() => setBatchRemoveProjectConfirm(false)}
        onConfirm={handleBatchRemoveProjects}
        title={t('sidebar.batchRemoveProjects', { count: selectedProjectIds.size })}
        description={t('sidebar.batchRemoveProjectsConfirm', { count: selectedProjectIds.size })}
        confirmText={t('common:remove')}
        variant="warning"
      />
    </div>
  )
}
