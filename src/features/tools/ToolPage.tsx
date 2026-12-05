import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeftIcon, CloseIcon } from '../../components/Icons'
import { IconButton } from '../../components/ui'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { TOOL_COMPONENTS } from './registry'
import { TOOL_META } from './toolMeta'
import type { ToolId } from './toolIds'

export function ToolPageSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="h-24 animate-pulse rounded-xl bg-bg-200/50" />
      <div className="h-40 animate-pulse rounded-xl bg-bg-200/40" />
    </div>
  )
}

interface ToolPageProps {
  toolId: ToolId
  onRequestClose?: () => void
  /** 移动端没有标签栏，用头部「返回」代替关闭按钮 */
  showBackButton?: boolean
}

/**
 * 工具页外壳：标题栏 + 懒加载内容。
 *
 * 工具标签和对话标签互斥占用整块对话区，所以这里不需要 pane 拆分能力，
 * 也不需要把任何东西写回 paneLayoutStore。
 */
export function ToolPage({ toolId, onRequestClose, showBackButton = false }: ToolPageProps) {
  const { t } = useTranslation('tools')
  const meta = TOOL_META[toolId]
  const Component = TOOL_COMPONENTS[toolId]
  const Icon = meta.icon
  const title = t(meta.titleKey)

  return (
    <div className="flex h-full min-h-0 flex-col" data-tool-page={toolId}>
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border-200/40 px-3">
        {showBackButton && onRequestClose && (
          <IconButton size="sm" aria-label={t('common.back')} title={t('common.back')} onClick={onRequestClose}>
            <ChevronLeftIcon size={16} />
          </IconButton>
        )}
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-bg-200/60 text-text-300">
          <Icon size={15} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[length:var(--fs-sm)] font-semibold text-text-100">{title}</h1>
          <p className="truncate text-[length:var(--fs-xs)] text-text-400">{t(meta.descriptionKey)}</p>
        </div>
        <div className="flex-1" />
        {!showBackButton && onRequestClose && (
          <IconButton size="sm" aria-label={t('common.closeTab')} title={t('common.closeTab')} onClick={onRequestClose}>
            <CloseIcon size={14} />
          </IconButton>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 py-4">
          <ErrorBoundary>
            <Suspense fallback={<ToolPageSkeleton />}>
              <Component />
            </Suspense>
          </ErrorBoundary>
          <p className="mt-4 text-[length:var(--fs-xs)] leading-relaxed text-text-500">{t('common.localOnly')}</p>
        </div>
      </div>
    </div>
  )
}
