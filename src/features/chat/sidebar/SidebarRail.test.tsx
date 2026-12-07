import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import { SidebarRail } from './SidebarRail'

vi.mock('./SidebarFooter', () => ({
  SidebarFooter: () => <div data-testid="sidebar-footer" />,
}))

const baseProps = {
  canNewSession: true,
  newSessionLabel: '新建会话',
  onNewSession: vi.fn(),
  onGoHome: vi.fn(),
  connectionState: 'connected',
  onOpenSettings: vi.fn(),
}

describe('SidebarRail tool entries', () => {
  it('不显示搜索按钮，保留首页和新建入口', () => {
    render(<SidebarRail {...baseProps} />)
    expect(screen.queryByRole('button', { name: i18n.t('chat:sidebar.searchChats') })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: i18n.t('chat:sidebar.home') })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: baseProps.newSessionLabel })).toBeInTheDocument()
  })

  it('renders one entry per tool', () => {
    const { container } = render(<SidebarRail {...baseProps} onOpenTool={vi.fn()} />)

    const entries = Array.from(container.querySelectorAll('[data-rail-tool]'))
    expect(entries.map(entry => entry.getAttribute('data-rail-tool'))).toEqual(['password', 'format', 'timestamp'])
    expect(screen.getByRole('button', { name: i18n.t('tools:password.title') })).toBeInTheDocument()
  })

  it('opens the tool on click', () => {
    const onOpenTool = vi.fn()
    render(<SidebarRail {...baseProps} onOpenTool={onOpenTool} />)

    fireEvent.click(screen.getByRole('button', { name: i18n.t('tools:format.title') }))
    expect(onOpenTool).toHaveBeenCalledWith('format')
  })

  it('marks the active tool and disables entries without a handler', () => {
    const { rerender } = render(<SidebarRail {...baseProps} onOpenTool={vi.fn()} activeToolId="timestamp" />)
    expect(screen.getByRole('button', { name: i18n.t('tools:timestamp.title') })).toHaveAttribute(
      'aria-current',
      'page',
    )

    rerender(<SidebarRail {...baseProps} />)
    expect(screen.getByRole('button', { name: i18n.t('tools:password.title') })).toBeDisabled()
  })
})
