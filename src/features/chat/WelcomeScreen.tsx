import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { LogoMark } from '../../components/Icons'
import { useServerStore } from '../../hooks/useServerStore'
import {
  formatKeybinding,
  keybindingStore,
  parseKeybinding,
  subscribeKeybindingStore,
  type KeybindingAction,
} from '../../store/keybindingStore'
import { detectRuntime } from '../../utils/platform'

interface WelcomeScreenProps {
  onNewChat: () => void
  onOpenProject: () => void
  onOpenServerSettings: () => void
  requiresServerConnection?: boolean
}

// Kbd：与设置页 / 命令面板同款的按键胶囊
function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-border-200 bg-bg-100 px-1.5 font-mono text-[length:var(--fs-xs)] font-medium leading-none text-text-300 shadow-[0_1px_0_0_var(--border-200)]">
      {children}
    </kbd>
  )
}

function ShortcutKeys({ combo }: { combo: string }) {
  if (!combo) return null
  const parts = formatKeybinding(parseKeybinding(combo)).split(' + ')
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {parts.map((part, index) => (
        <Kbd key={index}>{part}</Kbd>
      ))}
    </span>
  )
}

/**
 * 起始屏：没有活动标签时（关掉所有标签 / 点 logo 回首页）取代「空白新对话」。
 *
 * 空白 pane 在不知道项目归属时最容易让人迷路，这里只提供入口 + 快捷键提示，
 * 真正的对话仍由「新建对话」或左侧会话列表产生。
 */
export function WelcomeScreen({
  onNewChat,
  onOpenProject,
  onOpenServerSettings,
  requiresServerConnection = detectRuntime() === 'web',
}: WelcomeScreenProps) {
  const { t } = useTranslation(['chat', 'commands'])
  const { activeServer, healthMap } = useServerStore()
  const health = activeServer ? healthMap.get(activeServer.id) : undefined
  const needsConnection = requiresServerConnection && health?.status !== 'online'
  const connectionDescription =
    health?.status === 'unauthorized'
      ? 'chat:welcome.connectionUnauthorized'
      : health?.status === 'offline' || health?.status === 'error'
        ? 'chat:welcome.connectionFailed'
        : health?.status === 'checking'
          ? 'chat:welcome.connectionChecking'
          : 'chat:welcome.connectionDescription'
  // 订阅自定义快捷键：用户改绑后提示要跟着变
  const keybindings = useSyncExternalStore(subscribeKeybindingStore, () => keybindingStore.getAll())

  const shortcutOf = (action: KeybindingAction): string =>
    keybindings.find(item => item.action === action)?.currentKey ?? ''

  const rows: Array<{ label: string; combos: string[] }> = [
    { label: t('commands:newSession'), combos: [shortcutOf('newSession')] },
    { label: t('commands:openProject'), combos: [shortcutOf('openProject')] },
    { label: t('commands:commandPalette'), combos: [shortcutOf('commandPalette')] },
    { label: t('chat:welcome.switchTabs'), combos: [shortcutOf('previousTab'), shortcutOf('nextTab')] },
    { label: t('commands:toggleSidebar'), combos: [shortcutOf('toggleSidebar')] },
    { label: t('commands:openSettings'), combos: [shortcutOf('openSettings')] },
  ].filter(row => !needsConnection && detectRuntime() === 'desktop' && row.combos.some(Boolean))

  return (
    <div
      data-welcome-screen
      className="flex h-full w-full flex-1 flex-col items-center justify-center gap-8 overflow-auto p-8"
    >
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <LogoMark size={40} />
        <h1 className="text-[length:var(--fs-heading-1)] font-semibold text-text-100">
          {t(needsConnection ? 'chat:welcome.connectionTitle' : 'chat:welcome.title')}
        </h1>
        <p className="text-[length:var(--fs-base)] leading-relaxed text-text-300">
          {t(needsConnection ? connectionDescription : 'chat:welcome.description')}
        </p>
        {needsConnection && (
          <p className="text-[length:var(--fs-sm)] leading-relaxed text-text-400">{t('chat:welcome.connectionHint')}</p>
        )}
      </div>

      {needsConnection ? (
        <button
          type="button"
          onClick={onOpenServerSettings}
          className="rounded-lg bg-accent-main-100 px-4 py-2 text-[length:var(--fs-base)] font-medium text-oncolor-100 transition-colors hover:bg-accent-main-200 active:scale-[0.99]"
        >
          {t('chat:welcome.configureServer')}
        </button>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onNewChat}
            className="rounded-lg bg-accent-main-100 px-4 py-2 text-[length:var(--fs-base)] font-medium text-oncolor-100 transition-colors hover:bg-accent-main-200 active:scale-[0.99]"
          >
            {t('chat:welcome.newChat')}
          </button>
          <button
            type="button"
            onClick={onOpenProject}
            className="rounded-lg border border-border-200 px-4 py-2 text-[length:var(--fs-base)] text-text-200 transition-colors hover:bg-bg-200 hover:text-text-100 active:scale-[0.99]"
          >
            {t('commands:openProject')}
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <div className="w-full max-w-lg">
          <p className="mb-2 text-[length:var(--fs-xs)] font-medium uppercase tracking-wider text-text-500">
            {t('chat:welcome.shortcuts')}
          </p>
          <ul className="grid grid-cols-1 gap-x-12 gap-y-2.5 sm:grid-cols-2">
            {rows.map(row => (
              <li key={row.label} className="flex items-center justify-between gap-6">
                <span className="truncate text-[length:var(--fs-sm)] text-text-300">{row.label}</span>
                <span className="flex items-center gap-1">
                  {row.combos.filter(Boolean).map((combo, index) => (
                    <span key={combo + index} className="flex items-center gap-1">
                      {index > 0 && <span className="text-text-500">/</span>}
                      <ShortcutKeys combo={combo} />
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
