import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { CloseIcon, PlusIcon, SidebarIcon, SplitHorizontalIcon } from '../../components/Icons'
import { ProjectBadge } from '../../components/ProjectBadge'
import { useDragEdgeAutoScroll } from '../../hooks/useDragEdgeAutoScroll'
import {
  getInternalDragSnapshot,
  startInternalDrag,
  subscribeInternalDrag,
  subscribeInternalDrop,
} from '../../lib/internalDragCore'
import { messageStore } from '../../store/messageStore'
import { projectsStore } from '../../store/projectsStore'
import { sessionIndexStore } from '../../store/sessionIndexStore'
import { sessionInfoCache } from '../../store/sessionInfoCache'
import { isChatTab, sessionKeysOfLayout, type SessionTab, type TabContext } from '../../store/sessionTabsStore'
import { TOOL_META } from '../tools/toolMeta'
import { splitSessionKey } from '../../utils/sessionKey'
import { resolveTabProject, type TabProject } from './tabProject'
import {
  composeTabTitles,
  namedPaneEntries,
  paneEntries,
  primarySessionKeyOf,
  resolveSessionTabTitle,
  tabMaxWidth,
} from './sessionTabTitle'

const NO_NAMED_ENTRIES: ReturnType<typeof namedPaneEntries> = []
const NO_ENTRIES: ReturnType<typeof paneEntries> = []
const EMPTY_CONTEXT: TabContext = { serverId: null }

interface SessionTabsBarProps {
  tabs: SessionTab[]
  activeTabId: string | null
  busySessionIds?: ReadonlySet<string>
  onActivate: (tabId: string) => void
  onClose: (tabId: string) => void
  onCloseOthers?: (tabId: string) => void
  onCloseToRight?: (tabId: string) => void
  onRenameTab?: (tabId: string, title: string) => void
  onNewTab: () => void
  onMoveTab: (fromTabId: string, toTabId: string) => void
  onToggleSidebar: () => void
  sidebarExpanded: boolean
  showCollapseButton?: boolean
}

/** 单个会话的标题：messageStore 实时标题 → 交接缓存 → 会话索引（刷新恢复的标签）→ 兜底 */
function resolveTabSessionTitle(sessionKey: string): string {
  const parsed = splitSessionKey(sessionKey)
  const liveTitle = messageStore.getSessionState(sessionKey)?.title
  const cachedTitle = sessionInfoCache.get(parsed.serverId, parsed.sessionId)?.title
  // 刷新恢复的标签既没有实时标题也没有交接缓存，退回会话索引（与侧栏列表同源）
  const indexedTitle = sessionIndexStore
    .getSnapshot(parsed.serverId)
    .sessions.find(session => session.id === parsed.sessionId)?.title

  return resolveSessionTabTitle({
    sessionKey,
    liveTitle,
    cachedTitle: cachedTitle ?? indexedTitle,
    fallback: parsed.sessionId.slice(0, 12),
  })
}

function sameTitles(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((title, index) => title === b[index])
}

interface TabTitlesState {
  keys: string[]
  titles: string[]
}

/**
 * 标签里每个 pane 的标题。hooks 不能写在循环里，所以按整组会话订阅。
 *
 * `keys` 变化时在渲染期同步补齐标题（React 的「随 props 调整 state」模式），
 * 避免 pane 刚拿到会话的那一帧先渲染成空白再被 effect 补上。
 */
function useSessionTabTitles(sessionKeys: string[]): string[] {
  // 键集合本身是依赖：用拼接签名做 memo，effect 里就不再需要 ref
  const signature = sessionKeys.join('\n')
  const keys = useMemo(() => (signature ? signature.split('\n') : []), [signature])
  const [state, setState] = useState<TabTitlesState>(() => ({
    keys,
    titles: keys.map(resolveTabSessionTitle),
  }))

  if (state.keys !== keys) {
    setState({ keys, titles: keys.map(resolveTabSessionTitle) })
  }

  useEffect(() => {
    const recompute = () => {
      setState(previous => {
        if (previous.keys !== keys) return previous
        const next = keys.map(resolveTabSessionTitle)
        return sameTitles(previous.titles, next) ? previous : { keys, titles: next }
      })
    }
    recompute()
    const unsubscribers = keys.map(key => messageStore.subscribeSession(key, recompute))
    const unsubscribeIndex = sessionIndexStore.subscribe(recompute)
    return () => {
      unsubscribers.forEach(unsubscribe => unsubscribe())
      unsubscribeIndex()
    }
  }, [keys])

  return state.keys === keys ? state.titles : keys.map(resolveTabSessionTitle)
}

/** 标签所属项目的展示信息（项目列表可能还没加载，退回目录名） */
function useTabProject(context: TabContext): TabProject | null {
  const serverId = context.serverId ?? ''
  const snapshot = useSyncExternalStore(
    projectsStore.subscribe,
    () => projectsStore.getSnapshot(serverId),
    () => projectsStore.getSnapshot(serverId),
  )

  return useMemo(() => resolveTabProject(context, snapshot), [context, snapshot])
}

function SessionTabContextMenu({
  position,
  canRename,
  canCloseOthers,
  canCloseToRight,
  onRename,
  onCloseOthers,
  onCloseToRight,
  onDismiss,
}: {
  position: { x: number; y: number }
  canRename: boolean
  canCloseOthers: boolean
  canCloseToRight: boolean
  onRename: () => void
  onCloseOthers: () => void
  onCloseToRight: () => void
  onDismiss: () => void
}) {
  const { t } = useTranslation('chat')
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
      onDismiss()
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss()
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onDismiss])

  const items = [
    // 工具标签 / 没有会话的空白标签无法重命名：直接不渲染，而不是给一个永远灰着的项
    ...(canRename ? [{ key: 'rename', label: t('tabs.rename'), enabled: true, run: onRename }] : []),
    { key: 'closeOthers', label: t('tabs.closeOthers'), enabled: canCloseOthers, run: onCloseOthers },
    { key: 'closeRight', label: t('tabs.closeRight'), enabled: canCloseToRight, run: onCloseToRight },
  ]

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      data-session-tabs-menu
      className="fixed z-[9999] min-w-[160px] rounded-lg border border-border-200 bg-bg-100 p-1 shadow-lg"
      style={{
        left: Math.max(8, Math.min(position.x, window.innerWidth - 176)),
        top: Math.min(position.y, window.innerHeight - 132),
      }}
      onContextMenu={event => event.preventDefault()}
    >
      {items.map(item => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          disabled={!item.enabled}
          onClick={() => {
            onDismiss()
            item.run()
          }}
          className={`w-full rounded-md px-2.5 py-1.5 text-left text-[length:var(--fs-sm)] transition-colors ${
            item.enabled ? 'text-text-200 hover:bg-bg-200/60 hover:text-text-100' : 'text-text-500 cursor-not-allowed'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  )
}

function SessionTabItem({
  tab,
  active,
  busy,
  dragOver,
  canRename,
  canCloseOthers,
  canCloseToRight,
  editing,
  editingValue,
  editInputRef,
  onEditingValueChange,
  onEditSubmit,
  onEditCancel,
  onActivate,
  onClose,
  onCloseOthers,
  onCloseToRight,
  onStartRename,
  onPointerDrag,
}: {
  tab: SessionTab
  active: boolean
  busy: boolean
  dragOver: boolean
  canRename: boolean
  canCloseOthers: boolean
  canCloseToRight: boolean
  editing: boolean
  editingValue: string
  editInputRef: RefObject<HTMLInputElement | null>
  onEditingValueChange: (value: string) => void
  onEditSubmit: () => void
  onEditCancel: () => void
  onActivate: (tabId: string) => void
  onClose: (tabId: string) => void
  onCloseOthers?: (tabId: string) => void
  onCloseToRight?: (tabId: string) => void
  onStartRename: (tabId: string, currentTitle: string) => void
  onPointerDrag: (event: ReactPointerEvent<HTMLDivElement>, tabId: string) => void
}) {
  const { t } = useTranslation(['chat', 'tools'])
  // 标题 = 项目图标 + 每个 pane 的会话名（空 pane 不参与）；聚焦 pane 的名字加亮。
  // 工具标签没有 pane 树，标题直接取工具名。
  const detailEntries = tab.kind === 'chat' ? namedPaneEntries(tab.layout.root) : NO_NAMED_ENTRIES
  const allEntries = tab.kind === 'chat' ? paneEntries(tab.layout.root) : NO_ENTRIES
  const focusedSessionKey = tab.kind === 'chat' ? primarySessionKeyOf(tab.layout) : null
  const titles = useSessionTabTitles(detailEntries.map(entry => entry.sessionId))
  const project = useTabProject(tab.kind === 'chat' ? tab.context : EMPTY_CONTEXT)
  const focusedIndex = detailEntries.findIndex(entry => entry.sessionId === focusedSessionKey)
  const paneCount = allEntries.length
  const maxWidth = tabMaxWidth(paneCount)
  const ToolIcon = tab.kind === 'tool' ? TOOL_META[tab.toolId].icon : null

  const displayTitle =
    tab.kind === 'tool'
      ? t(`tools:${TOOL_META[tab.toolId].titleKey}`)
      : detailEntries.length > 0
        ? composeTabTitles(project?.name, titles)
        : [project?.name, t('chat:tabs.untitled')].filter(Boolean).join(' · ')
  // 悬停提示逐行列出完整标题，避免标签里被省略号吃掉
  const tooltip =
    tab.kind === 'tool'
      ? displayTitle
      : [
          project?.name,
          ...(detailEntries.length > 0
            ? detailEntries.map((_, index) =>
                index === focusedIndex ? `${titles[index]}（${t('chat:tabs.current')}）` : titles[index],
              )
            : [t('chat:tabs.untitled')]),
        ]
          .filter(Boolean)
          .join('\n')
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null)

  const handleMiddleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (event.button !== 1) return
      event.preventDefault()
      event.stopPropagation()
      onClose(tab.id)
    },
    [onClose, tab.id],
  )

  // 激活必须挂在「整行」上：startInternalDrag 在 pointerdown 时做了 setPointerCapture，
  // 浏览器会把后续 click 派发到捕获元素（这一行）而不是里面的按钮，
  // 于是按钮自己的 onClick 永远收不到点击。
  const handleActivateClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (editing) return
      if ((event.target as HTMLElement).closest('[data-session-tab-close], input')) return
      onActivate(tab.id)
    },
    [editing, onActivate, tab.id],
  )

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (
        tab.kind !== 'chat' ||
        !focusedSessionKey ||
        !canRename ||
        (event.target as HTMLElement).closest('[data-session-tab-close], input')
      )
        return
      // 复合标题下双击改的是「聚焦 pane」的会话，与路由、Header 重命名保持一致
      onStartRename(tab.id, titles[focusedIndex] ?? titles[0] ?? '')
    },
    [canRename, focusedIndex, focusedSessionKey, onStartRename, tab.id, tab.kind, titles],
  )

  const handleContextMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    setMenuPosition({ x: event.clientX, y: event.clientY })
  }, [])

  const dismissMenu = useCallback(() => setMenuPosition(null), [])

  return (
    <div
      data-session-tab-id={tab.id}
      data-session-tab-busy={busy || undefined}
      onPointerDown={event => {
        if ((event.target as HTMLElement).closest('[data-session-tab-close]')) return
        onPointerDrag(event, tab.id)
      }}
      onMouseDown={handleMiddleClick}
      onClick={handleActivateClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
      className={`group relative flex h-full min-w-[88px] shrink-0 select-none items-center gap-1 overflow-hidden rounded-md pl-2 pr-1 text-left ${
        active ? 'bg-bg-200/80 text-text-100' : 'text-text-400 hover:bg-bg-200/40 hover:text-text-200'
      } ${dragOver ? 'ring-1 ring-accent-main-100/50' : ''}`}
      style={{ maxWidth }}
      title={tooltip}
    >
      {editing ? (
        <input
          ref={editInputRef}
          type="text"
          value={editingValue}
          aria-label={t('tabs.rename')}
          onChange={event => onEditingValueChange(event.target.value)}
          onMouseDown={event => event.stopPropagation()}
          onPointerDown={event => event.stopPropagation()}
          onDoubleClick={event => event.stopPropagation()}
          onBlur={onEditSubmit}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              onEditSubmit()
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              onEditCancel()
            }
          }}
          className="min-w-0 flex-1 rounded bg-bg-000 px-1 text-[length:var(--fs-sm)] text-text-100 outline-none ring-1 ring-accent-main-100"
        />
      ) : (
        <button
          type="button"
          data-session-tab-title
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 text-[length:var(--fs-sm)]"
          aria-label={displayTitle}
        >
          {ToolIcon ? (
            <ToolIcon size={14} className="shrink-0 text-text-400" />
          ) : (
            project && <ProjectBadge name={project.name} isGit={project.isGit} size={18} />
          )}
          {tab.kind === 'tool' ? (
            <span data-tab-title-segment className="min-w-0 truncate">
              {displayTitle}
            </span>
          ) : detailEntries.length > 0 ? (
            <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
              {detailEntries.map((entry, index) => (
                <Fragment key={entry.paneId}>
                  {index > 0 && (
                    <span aria-hidden="true" className="shrink-0 text-text-500/60">
                      |
                    </span>
                  )}
                  <span
                    data-tab-title-segment
                    data-tab-title-focused={index === focusedIndex || undefined}
                    className={`min-w-0 truncate ${
                      active ? (index === focusedIndex ? 'text-text-100' : 'text-text-400') : ''
                    }`}
                  >
                    {titles[index]}
                  </span>
                </Fragment>
              ))}
            </span>
          ) : (
            <span data-tab-title-segment className="min-w-0 truncate">
              {t('chat:tabs.untitled')}
            </span>
          )}
          {paneCount > 1 && detailEntries.length < paneCount && (
            <span data-session-tab-split-hint className="flex shrink-0 items-center" aria-hidden="true">
              <SplitHorizontalIcon size={10} className="text-text-500" />
            </span>
          )}
        </button>
      )}
      {busy && (
        <span
          aria-hidden="true"
          data-tab-busy-dot
          className="absolute right-1 top-1 size-1.5 rounded-full bg-success-100"
        />
      )}
      <button
        type="button"
        data-session-tab-close
        onClick={event => {
          event.stopPropagation()
          onClose(tab.id)
        }}
        aria-label={t('tabs.closeTab')}
        title={t('tabs.closeTab')}
        className="shrink-0 rounded p-1 text-text-500 opacity-0 transition-opacity hover:bg-bg-300 hover:text-text-100 group-hover:opacity-100"
      >
        <CloseIcon size={10} />
      </button>

      {menuPosition && (
        <SessionTabContextMenu
          position={menuPosition}
          canRename={tab.kind === 'chat' && Boolean(focusedSessionKey)}
          canCloseOthers={canCloseOthers}
          canCloseToRight={canCloseToRight}
          onRename={() => onStartRename(tab.id, titles[focusedIndex] ?? titles[0] ?? '')}
          onCloseOthers={() => onCloseOthers?.(tab.id)}
          onCloseToRight={() => onCloseToRight?.(tab.id)}
          onDismiss={dismissMenu}
        />
      )}
    </div>
  )
}

export const SessionTabsBar = memo(function SessionTabsBar({
  tabs,
  activeTabId,
  busySessionIds,
  onActivate,
  onClose,
  onCloseOthers,
  onCloseToRight,
  onRenameTab,
  onNewTab,
  onMoveTab,
  onToggleSidebar,
  sidebarExpanded,
  showCollapseButton = true,
}: SessionTabsBarProps) {
  const { t } = useTranslation('chat')
  const tabsScrollRef = useRef<HTMLDivElement>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [editingTabId, setEditingTabId] = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState('')
  const editInputRef = useRef<HTMLInputElement>(null)
  const renamePendingRef = useRef(false)

  useDragEdgeAutoScroll(tabsScrollRef, { payloadKind: 'session-tab' })

  useEffect(() => {
    return subscribeInternalDrag(() => {
      const active = getInternalDragSnapshot().active
      if (!active || active.payload.kind !== 'session-tab') {
        setDraggedId(null)
        setDragOverId(null)
        return
      }

      setDraggedId(active.payload.id)
      const target = document
        .elementFromPoint(active.current.x, active.current.y)
        ?.closest<HTMLElement>('[data-session-tab-id]')
      const targetId = target?.dataset.sessionTabId
      setDragOverId(targetId && targetId !== active.payload.id ? targetId : null)
    })
  }, [])

  useEffect(() => {
    return subscribeInternalDrop(event => {
      if (event.payload.kind !== 'session-tab') return
      const target = document
        .elementFromPoint(event.point.x, event.point.y)
        ?.closest<HTMLElement>('[data-session-tab-id]')
      const targetId = target?.dataset.sessionTabId
      if (targetId && targetId !== event.payload.id) {
        onMoveTab(event.payload.id, targetId)
      }
      setDraggedId(null)
      setDragOverId(null)
    })
  }, [onMoveTab])

  // 标签被移除后不再渲染编辑框：按现有标签推导，避免额外 effect 回写 state
  const visibleEditingTabId = editingTabId && tabs.some(tab => tab.id === editingTabId) ? editingTabId : null

  useEffect(() => {
    if (!visibleEditingTabId) return
    editInputRef.current?.focus()
    editInputRef.current?.select()
  }, [visibleEditingTabId])

  const handleWheel = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    const container = tabsScrollRef.current
    if (!container || container.scrollWidth <= container.clientWidth) return

    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    if (delta === 0) return

    event.preventDefault()
    container.scrollLeft += delta
  }, [])

  const handlePointerDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>, tabId: string) => {
    startInternalDrag(event, { kind: 'session-tab', id: tabId })
  }, [])

  const startRename = useCallback((tabId: string, currentTitle: string) => {
    renamePendingRef.current = false
    setEditingTabId(tabId)
    setEditingValue(currentTitle)
  }, [])

  const cancelRename = useCallback(() => {
    renamePendingRef.current = false
    setEditingTabId(null)
    setEditingValue('')
  }, [])

  const submitRename = useCallback(() => {
    if (!editingTabId || renamePendingRef.current) return
    const nextTitle = editingValue.trim()
    if (!nextTitle) {
      cancelRename()
      return
    }
    renamePendingRef.current = true
    onRenameTab?.(editingTabId, nextTitle)
    renamePendingRef.current = false
    setEditingTabId(null)
    setEditingValue('')
  }, [cancelRename, editingTabId, editingValue, onRenameTab])

  return (
    <div
      data-session-tabs-bar
      className="flex h-9 shrink-0 items-center gap-1 border-b border-border-200/50 bg-bg-100 pr-1"
    >
      {showCollapseButton && (
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={
            sidebarExpanded
              ? t('sidebar.collapseSidebar', { defaultValue: '收起侧边栏' })
              : t('sidebar.expandSidebar', { defaultValue: '展开侧边栏' })
          }
          title={
            sidebarExpanded
              ? t('sidebar.collapseSidebar', { defaultValue: '收起侧边栏' })
              : t('sidebar.expandSidebar', { defaultValue: '展开侧边栏' })
          }
          className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-400 transition-colors hover:bg-bg-200 hover:text-text-100"
        >
          <SidebarIcon size={16} />
        </button>
      )}

      <div
        ref={tabsScrollRef}
        onWheel={handleWheel}
        className="flex h-full min-w-0 flex-1 items-center overflow-x-auto overflow-y-hidden no-scrollbar"
      >
        <div className="flex h-full min-w-max items-center gap-0.5 py-1">
          {tabs.map((tab, index) => {
            const busy = isChatTab(tab) && sessionKeysOfLayout(tab.layout).some(key => busySessionIds?.has(key))
            return (
              <SessionTabItem
                key={tab.id}
                tab={tab}
                active={tab.id === activeTabId}
                busy={busy}
                dragOver={dragOverId === tab.id && draggedId !== tab.id}
                canRename={Boolean(onRenameTab)}
                canCloseOthers={tabs.length > 1 && Boolean(onCloseOthers)}
                canCloseToRight={index < tabs.length - 1 && Boolean(onCloseToRight)}
                editing={visibleEditingTabId === tab.id}
                editingValue={editingValue}
                editInputRef={editInputRef}
                onEditingValueChange={setEditingValue}
                onEditSubmit={submitRename}
                onEditCancel={cancelRename}
                onActivate={onActivate}
                onClose={onClose}
                onCloseOthers={onCloseOthers}
                onCloseToRight={onCloseToRight}
                onStartRename={startRename}
                onPointerDrag={handlePointerDrag}
              />
            )
          })}
          <button
            type="button"
            onClick={onNewTab}
            aria-label={t('tabs.newTab')}
            title={t('tabs.newTab')}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-400 transition-colors hover:bg-bg-200 hover:text-text-100"
          >
            <PlusIcon size={16} />
          </button>
        </div>
      </div>
    </div>
  )
})
