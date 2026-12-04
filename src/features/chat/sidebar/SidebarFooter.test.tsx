import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import { SidebarFooter } from './SidebarFooter'

describe('SidebarFooter', () => {
  it('底部只做设置入口，不再显示上下文占用', () => {
    render(<SidebarFooter showLabels connectionState="connected" onOpenSettings={vi.fn()} />)

    expect(screen.getByRole('button', { name: i18n.t('chat:sidebar.settings') })).toBeInTheDocument()
    // 曾经的 「75.7k / 1.0M」+「8%」不应再出现
    expect(screen.queryByText(/\d+%/)).not.toBeInTheDocument()
    expect(screen.queryByText(/\/\s*1\.0M/)).not.toBeInTheDocument()
  })

  it('浮动菜单里不再有上下文用量块', () => {
    render(<SidebarFooter showLabels connectionState="connected" onOpenSettings={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:sidebar.settings') }))

    expect(screen.queryByText(i18n.t('chat:sidebar.contextUsage'))).not.toBeInTheDocument()
    // 设置入口本身仍在菜单里
    expect(screen.getAllByText(i18n.t('chat:sidebar.settings')).length).toBeGreaterThan(0)
  })

  it('收起态仍是可点击的设置入口', () => {
    const onOpenSettings = vi.fn()
    render(<SidebarFooter showLabels={false} connectionState="connected" onOpenSettings={onOpenSettings} />)

    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:sidebar.settings') }))

    // 按钮里的 label 与菜单项文案相同，菜单项渲染在 body 末尾
    const [, menuItem] = screen.getAllByText(i18n.t('chat:sidebar.settings'))
    fireEvent.click(menuItem)

    expect(onOpenSettings).toHaveBeenCalledTimes(1)
  })
})
