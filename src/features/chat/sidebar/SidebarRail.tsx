import { useTranslation } from 'react-i18next'
import { LogoMark, NewChatIcon, SearchIcon } from '../../../components/Icons'
import { SidebarFooter } from './SidebarFooter'

export const SIDEBAR_RAIL_WIDTH_PX = 49

interface SidebarRailProps {
  canNewSession: boolean
  newSessionLabel: string
  onNewSession: () => void
  onGoHome?: () => void
  onSearch: () => void
  connectionState: string
  onOpenSettings?: () => void
}

/**
 * 收起后仍常驻的竖条：logo / 新建 / 搜索 / 设置。
 * 只负责入口，展开内容全部在 `SidePanel` 的面板里。
 */
export function SidebarRail({
  canNewSession,
  newSessionLabel,
  onNewSession,
  onGoHome,
  onSearch,
  connectionState,
  onOpenSettings,
}: SidebarRailProps) {
  const { t } = useTranslation('chat')

  // 行高固定 32px：与面板的「搜索框 / 标签行 / 列表首行」一一对齐（pt-3.5 与面板的
  // pt-3 + 搜索行 pt-0.5 抵消），不要再加间距
  return (
    <div
      data-sidebar-rail
      className="flex h-full w-[49px] shrink-0 flex-col items-center overflow-hidden border-r border-border-200/40 pb-[var(--safe-area-inset-bottom)] pt-3.5"
    >
      <button
        type="button"
        onClick={onGoHome}
        aria-label={t('sidebar.home', { defaultValue: '返回首页' })}
        title={t('sidebar.home', { defaultValue: '返回首页' })}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-text-100 transition-colors hover:bg-bg-200"
      >
        <LogoMark size={22} />
      </button>

      <button
        type="button"
        onClick={onNewSession}
        disabled={!canNewSession}
        aria-label={newSessionLabel}
        title={newSessionLabel}
        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200 ${
          canNewSession
            ? 'text-text-300 hover:bg-bg-200 hover:text-text-100 active:scale-[0.98]'
            : 'cursor-default text-text-400/60'
        }`}
      >
        <NewChatIcon size={18} />
      </button>

      <button
        type="button"
        onClick={onSearch}
        aria-label={t('sidebar.searchChats')}
        title={t('sidebar.searchChats')}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-text-300 transition-all duration-200 hover:bg-bg-200 hover:text-text-100 active:scale-[0.98]"
      >
        <SearchIcon size={18} />
      </button>

      <div className="flex-1" />

      <SidebarFooter showLabels={false} connectionState={connectionState} onOpenSettings={onOpenSettings} />
    </div>
  )
}
