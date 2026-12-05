import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SessionTitleControl } from './Header'

function renderTitleControl(overrides: Partial<Parameters<typeof SessionTitleControl>[0]> = {}) {
  const props = {
    compact: false,
    isEditingTitle: false,
    editTitle: '',
    sessionTitle: '我的会话',
    titleInputRef: createRef<HTMLInputElement>(),
    setEditTitle: vi.fn(),
    setIsEditingTitle: vi.fn(),
    handleRename: vi.fn(),
    handleStartEdit: vi.fn(),
    onShare: vi.fn(),
    onMove: vi.fn(),
    moveDisabled: false,
    clickToRenameTitle: '点击重命名',
    moreActionsTitle: '会话操作',
    exportTitle: '导出会话',
    exportDesc: '导出为 Markdown',
    moveTitle: '移动到…',
    moveRunningTitle: '运行中不可移动',
    ...overrides,
  }
  return { ...render(<SessionTitleControl {...props} />), props }
}

describe('SessionTitleControl', () => {
  it('shows the title and keeps the actions entry by default', () => {
    const { props } = renderTitleControl()

    expect(screen.getByRole('button', { name: '我的会话' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '我的会话' }))
    expect(props.handleStartEdit).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '会话操作' })).toBeInTheDocument()
  })

  it('keeps the title next to the actions entry (no lone chevron)', () => {
    renderTitleControl()

    expect(screen.getByRole('button', { name: '我的会话' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '会话操作' })).toBeInTheDocument()
  })
})
