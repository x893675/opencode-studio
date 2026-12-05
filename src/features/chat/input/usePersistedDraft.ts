// ============================================
// usePersistedDraft — 输入草稿持久化（按会话/工作区）
//
// 存储维度对齐官方 composer/persistence（Persist.serverScoped(server,
// dir, sessionID, "prompt")）。恢复策略：
//   - restoreOnKeyChange = true（已有会话的 pane）：切标签 / 刷新后自动
//     回填未发送草稿；
//   - 默认 false（空白「新对话」pane）：只持久化不预填，按 ↑ 召回，
//     避免新建会话时看到上一次残留。
//
// 发送成功清空（clearPersistedDraft）。附件沿用 promptHistory 的
// 可序列化子集（data URL 内联图片不落盘）。
// ============================================

import { useCallback, useEffect, useRef } from 'react'
import { fromHistoryEntry, toHistoryAttachment, type PromptHistoryEntry } from '../../../store/promptHistoryStore'
import type { Attachment } from '../../attachment'

const SAVE_DEBOUNCE_MS = 300

interface PersistedDraftOptions {
  /** 持久化 key（null = 不持久化） */
  storageKey: string | null
  text: string
  attachments: Attachment[]
  setText: (text: string) => void
  setAttachments: (attachments: Attachment[]) => void
  /** key 变化（含首次挂载）时回填已存草稿；只对已有会话的 pane 开启 */
  restoreOnKeyChange?: boolean
  /** 临时暂停落盘（编辑队列消息时的注入内容不算用户草稿） */
  suspended?: boolean
}

/** 读取持久化草稿（供 ↑ 历史导航召回；不改动存储） */
export function readPersistedDraft(storageKey: string | null): { text: string; attachments: Attachment[] } | null {
  if (!storageKey) return null
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return null
    const entry = JSON.parse(raw) as PromptHistoryEntry
    const attachments = (entry.attachments ?? []).map(fromHistoryEntry)
    if (!entry.text && attachments.length === 0) return null
    return { text: entry.text ?? '', attachments }
  } catch {
    return null
  }
}

export function usePersistedDraft({
  storageKey,
  text,
  attachments,
  setText,
  setAttachments,
  restoreOnKeyChange = false,
  suspended = false,
}: PersistedDraftOptions) {
  // 当前 key 是否已完成切换清理（清理前不写盘，避免把上一个会话的内容写进新 key）
  const settledKeyRef = useRef<string | null>(null)
  // 切换后的首次空内容保存跳过删键：那是程序性清空，草稿要留到 ↑ 召回
  const skipEmptyDeleteKeyRef = useRef<string | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const storageKeyRef = useRef<string | null>(storageKey)
  const latestDraftRef = useRef({ text, attachments })
  const suspendedRef = useRef(suspended)
  const restoreRef = useRef(restoreOnKeyChange)

  storageKeyRef.current = storageKey
  latestDraftRef.current = { text, attachments }
  suspendedRef.current = suspended
  restoreRef.current = restoreOnKeyChange

  const writeDraft = useCallback((key: string, nextText: string, nextAttachments: Attachment[]) => {
    try {
      const serializable = nextAttachments.flatMap(attachment => {
        const item = toHistoryAttachment(attachment)
        return item ? [item] : []
      })
      const isEmpty = !nextText.trim() && serializable.length === 0
      if (isEmpty && skipEmptyDeleteKeyRef.current === key) {
        // 切换 key 时的程序性清空：保留已有草稿，只消费一次标记
        skipEmptyDeleteKeyRef.current = null
        return
      }
      skipEmptyDeleteKeyRef.current = null
      if (isEmpty) {
        localStorage.removeItem(key)
        return
      }
      localStorage.setItem(key, JSON.stringify({ text: nextText, attachments: serializable }))
    } catch {
      // 存储满/不可用时草稿退化为内存态
    }
  }, [])

  const flushDraft = useCallback(() => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    const key = storageKeyRef.current
    if (!key || settledKeyRef.current !== key || suspendedRef.current) return
    const draft = latestDraftRef.current
    writeDraft(key, draft.text, draft.attachments)
  }, [writeDraft])

  // key 变化（切会话/切标签/工作区）→ 按需回填；不回填时清空输入框，
  // 草稿留给 ↑ 召回
  useEffect(() => {
    if (!storageKey) return
    settledKeyRef.current = null
    skipEmptyDeleteKeyRef.current = storageKey
    if (restoreRef.current) {
      const draft = readPersistedDraft(storageKey)
      setText(draft?.text ?? '')
      setAttachments(draft?.attachments ?? [])
    } else {
      setText('')
      setAttachments([])
    }
    settledKeyRef.current = storageKey
    // 故意只随 key 执行：读写器引用随渲染变化但语义稳定
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  // 内容变化 → 防抖写盘；空草稿删除键
  useEffect(() => {
    if (!storageKey || suspended) return
    if (settledKeyRef.current !== storageKey) return
    if (saveTimerRef.current !== null) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null
      writeDraft(storageKey, text, attachments)
    }, SAVE_DEBOUNCE_MS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, text, attachments, suspended])

  // 卸载 / 页面隐藏时 flush 未落盘的防抖写入（切标签、刷新前的最后输入不丢）
  useEffect(() => {
    const handlePageHide = () => flushDraft()
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      flushDraft()
    }
  }, [flushDraft])
}

/** 会话作用域的草稿 key（官方 serverScoped(server, dir, sessionID) 同款维度） */
export function draftStorageKey(
  sessionId: string | null | undefined,
  directory: string | undefined,
  serverId?: string,
): string | null {
  if (sessionId) return `srv:draft:${sessionId}`
  if (!directory) return null
  // 空白「新对话」按项目作用域：多服务器下同一路径不能串草稿
  return serverId ? `srv:draft:workspace:${serverId}::${directory}` : `srv:draft:workspace:${directory}`
}

/** 发送成功后清空草稿（resetDraft 时同步删键） */
export function clearPersistedDraft(storageKey: string | null) {
  if (!storageKey) return
  try {
    localStorage.removeItem(storageKey)
  } catch {
    // 忽略
  }
}
