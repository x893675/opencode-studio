import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import type { AssistantMessage } from '../../../types/api/message'
import { messageStore } from '../../../store/messageStore'
import { ContextMeter } from './ContextMeter'

const LIMIT = 200000

function assistantWithInput(id: string, input: number): AssistantMessage {
  return {
    id,
    type: 'assistant',
    agent: 'default',
    model: { id: 'model-1', providerID: 'provider-1' },
    content: [{ type: 'text', text: 'reply' }],
    time: { created: 1 },
    tokens: { input, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  }
}

function seed(sessionId: string, input: number) {
  messageStore.setMessages(sessionId, [assistantWithInput('a1', input)])
}

describe('ContextMeter', () => {
  beforeEach(() => {
    messageStore.clearAll()
  })

  it('没有消息时不渲染', () => {
    const { container } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('显示该会话自身的上下文占用', () => {
    seed('s1', 16000)
    render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(screen.getByText('8%')).toBeInTheDocument()
  })

  it('分屏下各 pane 显示各自的占用，不跟随 focused session', () => {
    seed('pane-a', 20000)
    seed('pane-b', 100000)

    const { rerender } = render(<ContextMeter sessionId="pane-a" contextLimit={LIMIT} />)
    expect(screen.getByText('10%')).toBeInTheDocument()

    rerender(<ContextMeter sessionId="pane-b" contextLimit={LIMIT} />)
    expect(screen.getByText('50%')).toBeInTheDocument()
  })

  it('接近上限时变色：70% 警告、95% 危险', () => {
    seed('s1', 140000)
    const { unmount } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(screen.getByText('70%')).toHaveClass('text-warning-100')
    unmount()

    seed('s1', 190000)
    render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(screen.getByText('95%')).toHaveClass('text-danger-100')
  })

  it('平时用低对比度文字，避免抢占注意力', () => {
    seed('s1', 16000)
    render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(screen.getByText('8%')).toHaveClass('text-text-400')
  })

  it('点击打开上下文详情', () => {
    seed('s1', 16000)
    const onOpenDetails = vi.fn()
    render(<ContextMeter sessionId="s1" contextLimit={LIMIT} onOpenDetails={onOpenDetails} />)

    fireEvent.click(screen.getByRole('button'))
    expect(onOpenDetails).toHaveBeenCalledTimes(1)
  })

  it('紧凑模式只留环，仍可通过 aria-label 读到用量', () => {
    seed('s1', 16000)
    render(<ContextMeter sessionId="s1" contextLimit={LIMIT} compact />)

    expect(screen.queryByText('8%')).not.toBeInTheDocument()
    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      i18n.t('chat:inputFooter.contextUsage', { percent: 8 }),
    )
  })
})
