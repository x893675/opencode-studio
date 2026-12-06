import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeftIcon } from '../../components/Icons'
import { IconButton } from '../../components/ui'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { TOOL_COMPONENTS } from './registry'
import { TOOL_META } from './toolMeta'
import type { ToolId } from './toolIds'

export function ToolPageSkeleton() {
  return (
    <div className="h-full overflow-hidden px-5 py-4" aria-hidden="true">
      <div className="space-y-3">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-bg-200/50" />
        <div className="h-40 animate-pulse rounded-xl bg-bg-200/40" />
        <div className="h-24 animate-pulse rounded-xl bg-bg-200/40" />
      </div>
    </div>
  )
}

interface ToolPageProps {
  toolId: ToolId
  onRequestClose?: () => void
  /** 移动端没有标签栏，用一条窄返回行代替 */
  showBackButton?: boolean
}

/**
 * 工具页外壳。
 *
 * 桌面端标题、图标与关闭都在标签栏上，页内不再重复标题行；只有移动端没有
 * 标签栏，才渲染一条 40px 的「返回 + 标题」行。滚动与高度由各工具页自己
 * 决定（`ToolScroll` / `ToolFill`）。
 */
export function ToolPage({ toolId, onRequestClose, showBackButton = false }: ToolPageProps) {
  const { t } = useTranslation('tools')
  const meta = TOOL_META[toolId]
  const Component = TOOL_COMPONENTS[toolId]
  const title = t(meta.titleKey)

  return (
    <div className="flex h-full min-h-0 flex-col" data-tool-page={toolId} role="region" aria-label={title}>
      <h1 className="sr-only">{title}</h1>
      {showBackButton && onRequestClose && (
        <div data-tool-header className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border-200/40 px-2">
          <IconButton size="sm" aria-label={t('common.back')} title={t('common.back')} onClick={onRequestClose}>
            <ChevronLeftIcon size={16} />
          </IconButton>
          <span className="min-w-0 truncate text-[length:var(--fs-sm)] font-medium text-text-200">{title}</span>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <ErrorBoundary>
          <Suspense fallback={<ToolPageSkeleton />}>
            <Component />
          </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  )
}
