import { useCallback, useRef, useSyncExternalStore } from 'react'
import { messageStore } from '../store/messageStore'
import { paneLayoutStore } from '../store/paneLayoutStore'
import { computeSessionStats, isSameSessionStats } from './sessionStatsCompute'
import type { SessionStats } from './sessionStatsTypes'

export type { SessionStats } from './sessionStatsTypes'
export { formatTokens, formatCost } from './sessionStatsUtils'

/** 流式时 footer 统计最多每 200ms 推一次；结束/非流式立即更新 */
const STREAMING_STATS_INTERVAL_MS = 200

/**
 * 会话统计。
 *
 * 默认取当前 focused session（侧栏、详情弹窗的既有语义）；传入 `sessionId` 时
 * 读该会话自身的数据 —— 分屏下每个 pane 的输入框要显示自己的上下文用量，
 * 不能统一跟着 focused pane 走。
 *
 * 两组口径：
 *   - 上下文占用 / 明细 token 来自已加载消息（`computeSessionStats`），本来就是
 *     「当前窗口」语义；
 *   - `totalCost` 优先用服务端会话级累计值（`session.usage.updated` 与 SessionInfo
 *     快照维护），因为首屏只加载最近若干条消息、压缩还会丢掉历史，消息累加出来
 *     的「总费用」必然小于侧栏展示的会话总账。服务端还没给值时退回消息累加。
 *
 * 直接订 messageStore，流式期间节流通知，避免 footer 每 token 重渲。
 */
export function useSessionStats(contextLimit: number = 200000, sessionId?: string | null): SessionStats {
  const cacheRef = useRef<SessionStats | null>(null)

  const resolveSessionId = useCallback(
    // `undefined` = 没指定，跟随 focused；`null` = 明确「没有会话」（新会话），不回退
    () => (sessionId === undefined ? paneLayoutStore.getFocusedSessionId() : sessionId),
    [sessionId],
  )

  const getSnapshot = useCallback((): SessionStats => {
    const sid = resolveSessionId()
    const computed = computeSessionStats(messageStore.getVisibleMessages(sid), contextLimit)
    const sessionCost = messageStore.getSessionUsage(sid)?.cost
    const next = sessionCost === undefined ? computed : { ...computed, totalCost: sessionCost }
    const prev = cacheRef.current
    if (prev && isSameSessionStats(prev, next)) return prev
    cacheRef.current = next
    return next
  }, [contextLimit, resolveSessionId])

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      let timer: ReturnType<typeof setTimeout> | null = null

      const notifyNow = () => {
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        onStoreChange()
      }

      const schedule = () => {
        if (!messageStore.getIsStreaming(resolveSessionId())) {
          notifyNow()
          return
        }
        if (timer) return
        timer = setTimeout(() => {
          timer = null
          onStoreChange()
        }, STREAMING_STATS_INTERVAL_MS)
      }

      const unsubMessage = messageStore.subscribe(schedule)
      const unsubPane = paneLayoutStore.subscribe(schedule)
      return () => {
        unsubMessage()
        unsubPane()
        if (timer) clearTimeout(timer)
      }
    },
    [resolveSessionId],
  )

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
