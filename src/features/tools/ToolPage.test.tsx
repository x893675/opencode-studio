import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import i18n from '../../i18n'

vi.mock('./registry', () => ({
  TOOL_COMPONENTS: {
    password: () => <div data-testid="tool-stub" />,
    format: () => <div data-testid="tool-stub" />,
    timestamp: () => <div data-testid="tool-stub" />,
  },
}))

import { ToolPage } from './ToolPage'

beforeAll(async () => {
  await i18n.changeLanguage('zh-CN')
})

describe('ToolPage', () => {
  it('leaves the title to the tab bar on desktop', async () => {
    const { container } = render(<ToolPage toolId="password" onRequestClose={() => {}} />)

    expect(await screen.findByTestId('tool-stub')).toBeInTheDocument()
    // 桌面端没有页内标题行，也没有页内关闭按钮
    expect(container.querySelector('[data-tool-header]')).toBeNull()
    expect(screen.queryByRole('button', { name: '返回对话' })).toBeNull()
    // 页面语义仍然保留，只是视觉上隐藏
    expect(container.querySelector('h1')).toHaveClass('sr-only')
  })

  it('renders a compact back row on mobile', async () => {
    const onClose = vi.fn()
    const { container } = render(<ToolPage toolId="format" onRequestClose={onClose} showBackButton />)

    const header = container.querySelector('[data-tool-header]')
    expect(header).not.toBeNull()
    expect(within(header as HTMLElement).getByText('格式工具')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '返回对话' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
