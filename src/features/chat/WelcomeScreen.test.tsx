import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../i18n'
import { keybindingStore } from '../../store/keybindingStore'
import { WelcomeScreen } from './WelcomeScreen'

describe('WelcomeScreen', () => {
  beforeEach(() => {
    i18n.changeLanguage('zh-CN')
  })

  it('标题、说明与新建 / 打开项目入口都在', () => {
    const onNewChat = vi.fn()
    const onOpenProject = vi.fn()
    render(<WelcomeScreen onNewChat={onNewChat} onOpenProject={onOpenProject} />)

    expect(screen.getByRole('heading', { name: i18n.t('chat:welcome.title') })).toBeInTheDocument()
    expect(screen.getByText(i18n.t('chat:welcome.description'))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:welcome.newChat') }))
    expect(onNewChat).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: i18n.t('commands:openProject') }))
    expect(onOpenProject).toHaveBeenCalledTimes(1)
  })

  it('快捷键提示读取当前绑定，改绑后跟着变', () => {
    const { container, unmount } = render(<WelcomeScreen onNewChat={vi.fn()} onOpenProject={vi.fn()} />)

    const kbdText = () => [...container.querySelectorAll('kbd')].map(node => node.textContent)
    // 默认绑定是 Alt+N（拆成两个胶囊显示）
    expect(kbdText()).toContain('Alt')
    expect(kbdText()).toContain('N')

    act(() => {
      keybindingStore.setKeybinding('newSession', 'Meta+N')
    })
    const updated = [...container.querySelectorAll('kbd')].map(node => node.textContent)
    expect(updated).toContain('⌘')

    act(() => {
      keybindingStore.resetKeybinding('newSession')
    })
    unmount()
  })

  it('不渲染没有绑定值的行', () => {
    act(() => {
      keybindingStore.setKeybinding('openSettings', '')
    })
    const { container } = render(<WelcomeScreen onNewChat={vi.fn()} onOpenProject={vi.fn()} />)

    const labels = [...container.querySelectorAll('li')].map(node => node.textContent ?? '')
    expect(labels.some(text => text.includes(i18n.t('commands:openSettings')))).toBe(false)

    act(() => {
      keybindingStore.resetKeybinding('openSettings')
    })
  })
})
