import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../i18n'
import { keybindingStore } from '../../store/keybindingStore'
import type { ServerHealth } from '../../store/serverStore'
import { WelcomeScreen } from './WelcomeScreen'

const connection = vi.hoisted(() => ({
  runtime: 'desktop' as 'desktop' | 'web',
  activeServer: { id: 'local' } as { id: string } | null,
  healthMap: new Map<string, ServerHealth>(),
}))

vi.mock('../../hooks/useServerStore', () => ({
  useServerStore: () => connection,
}))

// 面板只在桌面端显示快捷键提示；固定成 macOS 让键帽断言可预期
vi.mock('../../utils/platform', () => ({
  detectRuntime: () => connection.runtime,
  detectPlatform: () => 'macos',
  isMacLike: () => true,
  leaderModifier: () => 'meta',
  leaderLabel: () => '⌘',
}))

describe('WelcomeScreen', () => {
  beforeEach(() => {
    i18n.changeLanguage('zh-CN')
    keybindingStore.resetAll()
    connection.runtime = 'desktop'
    connection.activeServer = { id: 'local' }
    connection.healthMap.clear()
  })

  it('标题、说明与新建 / 打开项目入口都在', () => {
    const onNewChat = vi.fn()
    const onOpenProject = vi.fn()
    render(<WelcomeScreen onNewChat={onNewChat} onOpenProject={onOpenProject} onOpenServerSettings={vi.fn()} />)

    expect(screen.getByRole('heading', { name: i18n.t('chat:welcome.title') })).toBeInTheDocument()
    expect(screen.getByText(i18n.t('chat:welcome.description'))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:welcome.newChat') }))
    expect(onNewChat).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: i18n.t('commands:openProject') }))
    expect(onOpenProject).toHaveBeenCalledTimes(1)
  })

  it('快捷键提示读取当前绑定，改绑后跟着变', () => {
    const { container, unmount } = render(
      <WelcomeScreen onNewChat={vi.fn()} onOpenProject={vi.fn()} onOpenServerSettings={vi.fn()} />,
    )

    const kbdText = () => [...container.querySelectorAll('kbd')].map(node => node.textContent)
    // 默认绑定 Leader+N 在 macOS 上显示为 ⌘ + N
    expect(kbdText()).toContain('⌘')
    expect(kbdText()).toContain('N')

    act(() => {
      keybindingStore.setKeybinding('newSession', 'Leader+Alt+N')
    })
    expect(kbdText()).toContain('⌥')

    act(() => {
      keybindingStore.resetKeybinding('newSession')
    })
    unmount()
  })

  it('不渲染没有绑定值的行', () => {
    act(() => {
      keybindingStore.setKeybinding('openSettings', '')
    })
    const { container } = render(
      <WelcomeScreen onNewChat={vi.fn()} onOpenProject={vi.fn()} onOpenServerSettings={vi.fn()} />,
    )

    const labels = [...container.querySelectorAll('li')].map(node => node.textContent ?? '')
    expect(labels.some(text => text.includes(i18n.t('commands:openSettings')))).toBe(false)

    act(() => {
      keybindingStore.resetKeybinding('openSettings')
    })
  })

  it.each([
    [undefined, 'connectionDescription'],
    ['checking', 'connectionChecking'],
    ['offline', 'connectionFailed'],
    ['error', 'connectionFailed'],
    ['unauthorized', 'connectionUnauthorized'],
  ] as const)('Web 端服务状态为 %s 时引导设置服务', (status, description) => {
    connection.runtime = 'web'
    if (status) connection.healthMap.set('local', { status })
    const onOpenServerSettings = vi.fn()
    const { container } = render(
      <WelcomeScreen onNewChat={vi.fn()} onOpenProject={vi.fn()} onOpenServerSettings={onOpenServerSettings} />,
    )

    expect(screen.getByRole('heading', { name: i18n.t('chat:welcome.connectionTitle') })).toBeInTheDocument()
    expect(screen.getByText(i18n.t(`chat:welcome.${description}`))).toBeInTheDocument()
    expect(screen.getByText(i18n.t('chat:welcome.connectionHint'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: i18n.t('chat:welcome.newChat') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: i18n.t('commands:openProject') })).not.toBeInTheDocument()
    expect(container.querySelector('kbd')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:welcome.configureServer') }))
    expect(onOpenServerSettings).toHaveBeenCalledTimes(1)
  })

  it('原生移动端同样显示连接引导', () => {
    render(
      <WelcomeScreen
        onNewChat={vi.fn()}
        onOpenProject={vi.fn()}
        onOpenServerSettings={vi.fn()}
        requiresServerConnection
      />,
    )
    expect(screen.getByRole('button', { name: i18n.t('chat:welcome.configureServer') })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: i18n.t('chat:welcome.newChat') })).not.toBeInTheDocument()
  })

  it('只判断当前服务，连接成功后恢复正常入口，切换到未连接服务后恢复引导', () => {
    connection.runtime = 'web'
    connection.healthMap.set('other', { status: 'online' })
    const props = {
      onNewChat: vi.fn(),
      onOpenProject: vi.fn(),
      onOpenServerSettings: vi.fn(),
    }
    const { rerender } = render(<WelcomeScreen {...props} />)
    expect(screen.getByRole('button', { name: i18n.t('chat:welcome.configureServer') })).toBeInTheDocument()

    connection.healthMap.set('local', { status: 'online' })
    rerender(<WelcomeScreen {...props} />)
    expect(screen.getByRole('button', { name: i18n.t('chat:welcome.newChat') })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: i18n.t('commands:openProject') })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: i18n.t('chat:welcome.configureServer') })).not.toBeInTheDocument()

    connection.activeServer = { id: 'unconfigured' }
    rerender(<WelcomeScreen {...props} />)
    expect(screen.getByRole('button', { name: i18n.t('chat:welcome.configureServer') })).toBeInTheDocument()
  })

  it('没有当前服务时也提供设置入口', () => {
    connection.runtime = 'web'
    connection.activeServer = null
    render(<WelcomeScreen onNewChat={vi.fn()} onOpenProject={vi.fn()} onOpenServerSettings={vi.fn()} />)
    expect(screen.getByRole('button', { name: i18n.t('chat:welcome.configureServer') })).toBeInTheDocument()
  })
})
