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

function circles(container: HTMLElement) {
  const svg = container.querySelector('svg') as SVGSVGElement
  const [track, arc] = svg.querySelectorAll('circle')
  return { svg, track, arc }
}

/** 弧线实际画出的长度（px）：周长 − dashoffset */
function arcLength(arc: SVGCircleElement) {
  return Number(arc.getAttribute('stroke-dasharray')) - Number(arc.getAttribute('stroke-dashoffset'))
}

describe('ContextMeter', () => {
  beforeEach(() => {
    messageStore.clearAll()
  })

  it('没有消息时不渲染', () => {
    const { container } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('只显示环，不显示百分比文字', () => {
    seed('s1', 16000)
    const { container } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)

    const button = screen.getByRole('button')
    expect(button).toHaveTextContent('')
    expect(circles(container).svg).not.toBeNull()
    // 数值只通过 aria-label / title 暴露
    expect(button).toHaveAttribute('aria-label', i18n.t('chat:inputFooter.contextUsage', { percent: 8 }))
    expect(button).toHaveAttribute('title', expect.stringContaining('8%'))
  })

  it('显示该会话自身的上下文占用', () => {
    seed('s1', 16000)
    render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      i18n.t('chat:inputFooter.contextUsage', { percent: 8 }),
    )
  })

  it('分屏下各 pane 显示各自的占用，不跟随 focused session', () => {
    seed('pane-a', 20000)
    seed('pane-b', 100000)

    const { rerender } = render(<ContextMeter sessionId="pane-a" contextLimit={LIMIT} />)
    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      i18n.t('chat:inputFooter.contextUsage', { percent: 10 }),
    )

    rerender(<ContextMeter sessionId="pane-b" contextLimit={LIMIT} />)
    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-label',
      i18n.t('chat:inputFooter.contextUsage', { percent: 50 }),
    )
  })

  it('接近上限时弧线变色：70% 警告、95% 危险', () => {
    seed('s1', 140000)
    const { container, unmount } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(circles(container).arc).toHaveClass('text-warning-100')
    unmount()

    seed('s1', 190000)
    const { container: hot } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)
    expect(circles(hot).arc).toHaveClass('text-danger-100')
  })

  it('两种主题下环都有对比：轨道与弧线都用随主题翻转的 token', () => {
    seed('s1', 16000)
    const { container } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)

    const { track, arc } = circles(container)
    // text-100 是主文本色：亮色主题深墨绿、暗色主题接近白，40%~100% 的用法两边都有对比
    expect(track).toHaveClass('text-text-100/55')
    expect(arc).toHaveClass('text-text-100')
    // 不能再用写死亮色的 token（text-400 在暗色主题下几乎和背景同亮度）
    expect(arc.className.baseVal).not.toMatch(/text-text-(300|400|500)/)
  })

  it('点击打开上下文详情', () => {
    seed('s1', 16000)
    const onOpenDetails = vi.fn()
    render(<ContextMeter sessionId="s1" contextLimit={LIMIT} onOpenDetails={onOpenDetails} />)

    fireEvent.click(screen.getByRole('button'))
    expect(onOpenDetails).toHaveBeenCalledTimes(1)
  })

  it('环在低占用时也看得见：轨道是实色，弧线有最小长度', () => {
    // 1%：真实弧长只有 0.4px，端点圆都比它还大，画出来等于没有
    seed('s1', 2000)
    const { container } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)

    const { svg, arc } = circles(container)
    expect(svg).toHaveAttribute('width', '16')
    expect(arcLength(arc)).toBeGreaterThanOrEqual(1.6)
  })

  it('有真实占用时按真实比例画弧，不被最小值覆盖', () => {
    seed('s1', 100000) // 50%
    const { container } = render(<ContextMeter sessionId="s1" contextLimit={LIMIT} />)

    const { arc } = circles(container)
    expect(arcLength(arc)).toBeCloseTo(Number(arc.getAttribute('stroke-dasharray')) / 2, 1)
  })
})
