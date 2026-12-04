import { useTranslation } from 'react-i18next'
import { CircularProgress } from '../../../components/CircularProgress'
import { formatCost, formatTokens, useSessionStats } from '../../../hooks'

/**
 * 最小弧长（占圆周的比例）。真实占用 1% 的弧长不到 1px，端点圆都比它大，
 * 低占用时弧线实际上看不见，只剩一条轨道。给一个下限，保证「刚用了一点」
 * 和「完全没用」在视觉上可区分。
 */
const MIN_SWEEP = 0.04

/**
 * 会话上下文占用指示器。
 *
 * 放在输入框工具栏右侧、附件按钮左边：只有一个环，不显示百分比文字。
 * 具体数值在 title / aria-label 里，点击打开上下文详情。
 *
 * 颜色全部走随主题翻转的 token（项目没有 `.dark` 变体，切主题只换 CSS 变量，
 * 所以必须靠会翻转的 token 而不是 dark: 前缀）：轨道 `text-100/55`、弧线 `text-100`
 * —— text-100 是主文本色，亮色主题下是深墨绿、暗色主题下接近白，两边都有对比。
 * ≥70% 转黄、≥90% 转红。
 *
 * 必须传 `sessionId` —— 分屏下每个 pane 显示自己的用量，不能统一跟
 * focused session 走。没有消息时整块不渲染（不再出现 `0%` 的空环）。
 */
export interface ContextMeterProps {
  sessionId?: string | null
  contextLimit?: number
  onOpenDetails?: () => void
  /** 追加到触发按钮的样式（例如工具栏里的固定尺寸） */
  className?: string
}

export function ContextMeter({ sessionId, contextLimit = 200000, onOpenDetails, className = '' }: ContextMeterProps) {
  const { t } = useTranslation('chat')
  const stats = useSessionStats(contextLimit, sessionId)

  if (stats.contextUsed <= 0) return null

  const percent = Math.round(stats.contextPercent)
  // 平时用主文本色，对比度拉满；超过阈值才换成语义色
  const arcTone = percent >= 90 ? 'text-danger-100' : percent >= 70 ? 'text-warning-100' : 'text-text-100'
  const label = t('inputFooter.contextUsage', { percent })
  const title = `${formatTokens(stats.contextUsed)} / ${formatTokens(stats.contextLimit)} · ${percent}% · ${formatCost(stats.totalCost)}`

  return (
    <button
      type="button"
      onClick={onOpenDetails}
      aria-label={label}
      title={title}
      className={`shrink-0 inline-flex items-center justify-center rounded-lg leading-none transition-colors hover:bg-bg-200 ${className}`}
    >
      <CircularProgress
        progress={Math.max(stats.contextPercent / 100, MIN_SWEEP)}
        size={16}
        strokeWidth={2.5}
        trackClassName="text-text-100/55"
        progressClassName={arcTone}
      />
    </button>
  )
}
