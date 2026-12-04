// ============================================
// SearchResults — 侧栏全局搜索结果
//
// 搜索范围：项目（名称 / 路径）+ 会话（服务端 title 搜索）
//   - 项目：本地即时过滤（自动发现出来的项目列表）
//   - 会话：per-server API 搜索（getSessions({search}, serverId)，防抖 300ms）
//
// 结果按「服务器 → 项目 → 会话」分组，与浏览视图结构一致。
// 会话行必须带项目标识：跨项目列表里光有标题分不清归属。
// ============================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getSessions, type ApiSession } from '../../../api'
import { makeSessionKey } from '../../../utils/sessionKey'
import { sessionDisplayTitle } from '../../../utils/sessionTitle'
import { serverStore } from '../../../store/serverStore'
import { multiServerStore, useMultiServerStore } from '../../../store/multiServerStore'
import { useDirectory } from '../../../contexts/useDirectory'
import { useProjects } from '../../../hooks/useProjects'
import { ChevronDownIcon, FolderIcon, MessageSquareIcon } from '../../../components/Icons'
import { useServerStore } from '../../../hooks/useServerStore'
import { healthToConnectionDisplay, type ConnectionDisplayState } from '../../../utils/connectionDisplay'

function statusDotClass(state: ConnectionDisplayState): string {
  switch (state) {
    case 'connected':
      return 'bg-success-100'
    case 'connecting':
      return 'bg-warning-100'
    case 'error':
      return 'bg-danger-100'
    default:
      return 'bg-text-500/50'
  }
}

/** 关键词分词（空格分隔，任一分词命中即匹配） */
function splitTerms(search: string): string[] {
  return search.trim().toLowerCase().split(/\s+/).filter(Boolean)
}

interface ServerSearchGroupProps {
  serverId: string
  search: string
  selectedSessionId: string | null
  onSelectSession: (session: ApiSession & { serverId?: string }) => void
  /** 是否显示服务器组头（多服务器模式；单服务器模式直接平铺项目/会话） */
  showHeader?: boolean
}

function ServerSearchGroup({
  serverId,
  search,
  selectedSessionId,
  onSelectSession,
  showHeader = true,
}: ServerSearchGroupProps) {
  const { t } = useTranslation(['chat', 'common'])
  const { setCurrentDirectory } = useDirectory()
  const server = serverStore.getServer(serverId)
  const { getHealth } = useServerStore()
  const health = getHealth(serverId)
  const displayState = healthToConnectionDisplay(health)
  const [expanded, setExpanded] = useState(true)
  const { projects } = useProjects(serverId)

  // 本地匹配：项目名 / 项目路径 / 服务器名 / URL
  const matchedProjects = useMemo(() => {
    const terms = splitTerms(search)
    if (terms.length === 0) return []
    return projects.filter(node => {
      const haystack = `${node.name} ${node.directory}`.toLowerCase()
      return terms.some(term => haystack.includes(term))
    })
  }, [projects, search])

  const serverMatched = useMemo(() => {
    const terms = splitTerms(search)
    if (terms.length === 0) return false
    const name = server?.name ?? serverId
    const url = server?.url ?? ''
    return terms.some(term => name.toLowerCase().includes(term) || url.toLowerCase().includes(term))
  }, [server, serverId, search])

  // 会话：per-server API 搜索（防抖）
  // 结果与「查到它的关键词」一起存，避免清空关键词时 setState-in-effect，
  // 也避免上一次搜索的残留结果闪现在新关键词下面。
  const [result, setResult] = useState<{ query: string; sessions: ApiSession[]; loading: boolean }>({
    query: '',
    sessions: [],
    loading: false,
  })
  const requestIdRef = useRef(0)

  useEffect(() => {
    const requestId = ++requestIdRef.current
    if (splitTerms(search).length === 0) return
    const timer = window.setTimeout(() => {
      setResult({ query: search, sessions: [], loading: true })
      // 官方命令面板同款：只要根会话（parentID: null），limit 50
      getSessions({ parentID: null, search, limit: 50 }, serverId)
        .then(data => {
          if (requestId === requestIdRef.current) setResult({ query: search, sessions: data, loading: false })
        })
        .catch(() => {
          if (requestId === requestIdRef.current) setResult({ query: search, sessions: [], loading: false })
        })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, serverId])

  const matched = result.query === search
  const sessions = matched ? result.sessions : []
  const isLoadingSessions = matched && result.loading

  // 会话 → 项目（搜索结果是跨项目的，必须能显示归属）
  const projectNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const node of projects) {
      for (const id of node.samePathProjectIds) map.set(id, node.name)
    }
    return map
  }, [projects])

  const hasMatch = serverMatched || matchedProjects.length > 0 || sessions.length > 0
  if (!hasMatch) return null

  const displayName = server?.name ?? serverId
  const projectCount = matchedProjects.length
  const sessionCount = sessions.length

  const body = (
    <div className="ml-1.5 pl-2 border-l border-border-200/40">
      {matchedProjects.map(node => (
        <button
          key={node.key}
          type="button"
          onClick={() => {
            if (multiServerStore.isEnabled()) multiServerStore.setFocusedServerId(serverId)
            setCurrentDirectory(node.directory)
          }}
          className="flex w-full items-center gap-2 px-2 py-1 rounded-md text-left hover:bg-bg-200/40"
          title={node.directory}
        >
          <FolderIcon size={13} className="shrink-0 text-text-400" />
          <span className="min-w-0 flex-1 truncate text-[length:var(--fs-sm)] text-text-200">{node.name}</span>
          <span className="shrink-0 max-w-[40%] truncate text-[length:var(--fs-xxs)] text-text-400/70">
            {node.directory}
          </span>
        </button>
      ))}

      {sessions.map(session => {
        // 精确匹配复合 key（serverId::sessionId）：两个服务器连同一后端时 session.id 相同，
        // 用 endsWith 会把两个服务器的同名 session 都高亮，必须带服务器前缀精确匹配
        const isSelected = !!selectedSessionId && selectedSessionId === makeSessionKey(serverId, session.id)
        const projectName = projectNameById.get(session.projectID ?? '')
        return (
          <button
            key={session.id}
            type="button"
            onClick={() => onSelectSession({ ...session, serverId })}
            className={`flex w-full items-center gap-2 px-2 py-1 rounded-md text-left hover:bg-bg-200/40 ${
              isSelected ? 'bg-bg-200/60' : ''
            }`}
            title={session.location?.directory}
          >
            <MessageSquareIcon size={13} className="shrink-0 text-text-400" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[length:var(--fs-sm)] text-text-200">
                {sessionDisplayTitle(session, {
                  newSession: t('commands:sessions.newSession'),
                  childSession: t('commands:sessions.childSession'),
                })}
              </span>
              {projectName && (
                <span className="truncate text-[length:var(--fs-xxs)] text-text-400/80">{projectName}</span>
              )}
            </span>
          </button>
        )
      })}

      {isLoadingSessions && sessions.length === 0 && (
        <div className="px-2 py-1 text-[length:var(--fs-xxs)] text-text-400/70">
          {t('sidebar.searchingSessions', { defaultValue: '搜索会话中…' })}
        </div>
      )}

      {serverMatched && sessions.length === 0 && matchedProjects.length === 0 && (
        <div className="px-2 py-1 text-[length:var(--fs-xxs)] text-text-400/70">
          {t('sidebar.searchServerMatchHint', { defaultValue: '服务器匹配 · 点击组头切换焦点' })}
        </div>
      )}
    </div>
  )

  if (!showHeader) return body

  return (
    <div className="mb-0.5">
      <button
        type="button"
        onClick={() => {
          multiServerStore.setFocusedServerId(serverId)
          setExpanded(prev => !prev)
        }}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left select-none hover:bg-bg-200/40"
        title={server?.url ?? serverId}
      >
        <span className="relative size-5 shrink-0 flex items-center justify-center">
          <span className={`h-2 w-2 rounded-full ${statusDotClass(displayState)}`} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-sm)] font-medium text-text-300">
          {displayName}
          {health?.status === 'online' && health.version ? ` · v${health.version}` : ''}
        </span>
        {(projectCount > 0 || sessionCount > 0) && (
          <span className="shrink-0 text-[length:var(--fs-xxs)] text-text-400/80">
            {projectCount > 0 ? `${projectCount}${t('sidebar.searchFolderUnit', { defaultValue: ' 项目' })}` : ''}
            {projectCount > 0 && sessionCount > 0 ? ' · ' : ''}
            {sessionCount > 0 ? `${sessionCount}${t('sidebar.searchSessionUnit', { defaultValue: ' 会话' })}` : ''}
          </span>
        )}
        <ChevronDownIcon
          size={12}
          className={`shrink-0 text-text-400 transition-transform duration-150 ${expanded ? '' : '-rotate-90'}`}
        />
      </button>

      {expanded && body}
    </div>
  )
}

interface SearchResultsProps {
  search: string
  selectedSessionId: string | null
  onSelectSession: (session: ApiSession & { serverId?: string }) => void
}

export function SearchResults({ search, selectedSessionId, onSelectSession }: SearchResultsProps) {
  const { t } = useTranslation(['chat', 'common'])
  const multiServerConfig = useMultiServerStore()
  const activeServerId = serverStore.getActiveServerId()

  // 多服务器模式：白名单服务器（过滤已删除的）；单服务器：活动服务器
  const serverIds = useMemo(() => {
    if (multiServerConfig.enabled) {
      return multiServerConfig.subscribedServerIds.filter(id => serverStore.getServers().some(s => s.id === id))
    }
    return [activeServerId]
  }, [multiServerConfig, activeServerId])

  if (splitTerms(search).length === 0) return null

  return (
    <div className="h-full overflow-y-auto custom-scrollbar px-1.5 py-1 select-none">
      <div className="px-2 pt-1 pb-1.5 text-[length:var(--fs-xxs)] font-medium uppercase tracking-wider text-text-400">
        {t('sidebar.searchResults', { defaultValue: 'Search results' })}
      </div>
      {serverIds.map(serverId => (
        <ServerSearchGroup
          key={serverId}
          serverId={serverId}
          search={search}
          selectedSessionId={selectedSessionId}
          onSelectSession={onSelectSession}
          showHeader={multiServerConfig.enabled}
        />
      ))}
      <div className="px-2 py-3 text-center text-[length:var(--fs-xs)] text-text-400/70">
        {t('sidebar.searchHint', { defaultValue: '按项目或会话名称搜索' })}
      </div>
    </div>
  )
}
