import { useTranslation } from 'react-i18next'
import { CircularProgress } from '../../../components/CircularProgress'
import { formatCost, formatTokens, useSessionStats } from '../../../hooks'

/**
 * 会话上下文占用指示器。
 *
 * 放在输入框下方的状态行右侧：平时只有一个低对比度的小环 + 百分比，
 * ≥70% 转黄、≥90% 转红，点击打开上下文详情。
 *
 * 必须传 `sessionId` —— 分屏下每个 pane 显示自己的用量，不能统一跟
 * focused session 走。没有消息时整块不渲染（不再出现 `0%` 的空环）。
 */
export interface ContextMeterProps {
  sessionId?: string | null
  contextLimit?: number
  /** 窄屏：只留环，隐藏百分比文字 */
  compact?: boolean
  onOpenDetails?: () => void
  /** 追加到触发按钮的样式（例如工具栏里的固定尺寸） */
  className?: string
}

export function ContextMeter({
  sessionId,
  contextLimit = 200000,
  compact = false,
  onOpenDetails,
  className = '',
}: ContextMeterProps) {
  const { t } = useTranslation('chat')
  const stats = useSessionStats(contextLimit, sessionId)

  if (stats.contextUsed <= 0) return null

  const percent = Math.round(stats.contextPercent)
  const tone = percent >= 90 ? 'text-danger-100' : percent >= 70 ? 'text-warning-100' : 'text-text-400'
  const label = t('inputFooter.contextUsage', { percent })
  const title = `${formatTokens(stats.contextUsed)} / ${formatTokens(stats.contextLimit)} · ${percent}% · ${formatCost(stats.totalCost)}`

  return (
    <button
      type="button"
      onClick={onOpenDetails}
      aria-label={label}
      title={title}
      className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-1 py-0.5 leading-none transition-colors hover:bg-bg-200/60 hover:text-text-200 ${className}`}
    >
      <CircularProgress
        progress={stats.contextPercent / 100}
        size={12}
        strokeWidth={2}
        trackClassName="text-text-100/10"
        progressClassName={tone}
      />
      {!compact && <span className={`tabular-nums text-[length:var(--fs-xxs)] ${tone}`}>{percent}%</span>}
    </button>
  )
}
