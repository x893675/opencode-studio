import type { ReactNode } from 'react'
import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MessageRenderer } from './MessageRenderer'
import type { AssistantContent, AssistantMessage } from '../../types/api/message'

vi.mock('motion/mini', () => ({ animate: () => Promise.resolve() }))

vi.mock('../../hooks/useInputCapabilities', () => ({
  useInputCapabilities: () => ({ preferTouchUi: false, canHover: true, hasCoarsePointer: false, hasTouch: false }),
}))

const theme = {
  collapseUserMessages: false,
  renderUserMarkdown: false,
  stepFinishDisplay: {
    latestOnly: true,
    turnDuration: false,
    tokens: false,
    cache: false,
    cost: false,
    duration: false,
    agent: false,
    model: false,
    completedAt: false,
  },
  completedAtFormat: 'time' as const,
  actionsOnLatestAssistantOnly: true,
  descriptiveToolSteps: true,
  inlineToolRequests: false,
  immersiveMode: true,
  compactInlinePermission: true,
  processCollapseEnabled: false,
  reasoningDisplayMode: 'markdown' as 'markdown' | 'off',
}

vi.mock('../../hooks/useTheme', () => ({ useTheme: () => theme }))

vi.mock('../../components/MarkdownRenderer', () => ({
  MarkdownRenderer: ({ content }: { content: string }) => <div>{content}</div>,
}))

vi.mock('../../components/ui', async importOriginal => ({
  ...(await importOriginal<typeof import('../../components/ui')>()),
  CopyButton: () => null,
  SmoothHeight: ({ children }: { children: ReactNode }) => <>{children}</>,
}))

let sequence = 0

function tool(name: string, running = false): AssistantContent {
  sequence += 1
  return {
    type: 'tool',
    id: `tool-${sequence}`,
    name,
    time: { created: sequence },
    state: running
      ? { status: 'running', input: {}, metadata: {} }
      : { status: 'completed', input: {}, metadata: {}, content: [{ type: 'text', text: 'ok' }] },
  } as AssistantContent
}

/** 真实流式形态：每个工具前都有一段还没收到 delta 的空文本 */
function message(content: AssistantContent[], streaming: boolean): AssistantMessage {
  sequence += 1
  return {
    type: 'assistant',
    id: `assistant-${sequence}`,
    agent: 'build',
    model: { id: 'model', providerID: 'provider' },
    content,
    time: streaming ? { created: sequence } : { created: sequence, completed: sequence + 100 },
  } as AssistantMessage
}

/** 所有「读取了 / 搜索了 / 正在读取」摘要行 */
function summaryLines(container: HTMLElement): string[] {
  return [...container.querySelectorAll('button')]
    .map(button => button.textContent?.trim() ?? '')
    .filter(text => /^(Read|Searched|Reading)/.test(text))
}

const openPanels = (container: HTMLElement) => container.querySelectorAll('.grid-rows-\\[1fr\\]').length

describe('描述型步骤：摘要行不随流式状态跳变', () => {
  it('流式中与完成后是同一条摘要行', () => {
    const streaming = render(
      <MessageRenderer
        message={message(
          [
            { type: 'text', text: '' },
            tool('read'),
            { type: 'text', text: '' },
            tool('read'),
            { type: 'text', text: '' },
            tool('grep'),
            { type: 'text', text: '' },
            tool('read', true),
          ],
          true,
        )}
      />,
    )
    const completed = render(
      <MessageRenderer
        message={message(
          [
            { type: 'text', text: '' },
            tool('read'),
            { type: 'text', text: '' },
            tool('read'),
            { type: 'text', text: '' },
            tool('grep'),
            { type: 'text', text: '' },
            tool('read'),
          ],
          false,
        )}
      />,
    )

    expect(summaryLines(streaming.container)).toHaveLength(1)
    expect(summaryLines(completed.container)).toHaveLength(1)
    expect(summaryLines(streaming.container)[0]).toBe('Read 2 files, searched for 1 pattern, reading file')
    expect(summaryLines(completed.container)[0]).toBe('Read 3 files, searched for 1 pattern')
  })

  it('思考过程关闭时，工具不再被不可见的思考拆成多条摘要', () => {
    theme.reasoningDisplayMode = 'off'
    const { container } = render(
      <MessageRenderer
        message={message(
          [tool('read'), { type: 'reasoning', text: '思考' }, tool('read'), { type: 'text', text: '正文' }],
          false,
        )}
      />,
    )

    expect(summaryLines(container)).toEqual(['Read 2 files'])
    theme.reasoningDisplayMode = 'markdown'
  })
})

describe('描述型步骤：不会因为工具活跃而来回展开', () => {
  it('沉浸模式下 read 运行中也不自动展开 body', () => {
    const { container } = render(<MessageRenderer message={message([tool('read'), tool('read', true)], true)} />)

    expect(openPanels(container)).toBe(0)
  })

  it('过程折叠开启时同样只留一行摘要，且不展开', () => {
    theme.processCollapseEnabled = true
    const { container } = render(
      <MessageRenderer
        message={message(
          [tool('read'), { type: 'text', text: '' }, tool('grep'), { type: 'text', text: '' }, tool('read', true)],
          true,
        )}
      />,
    )

    expect(summaryLines(container)).toEqual(['Read 1 file, searched for 1 pattern, reading file'])
    expect(openPanels(container)).toBe(0)
    theme.processCollapseEnabled = false
  })

  it('用户点击后仍然可以展开', () => {
    const { container } = render(<MessageRenderer message={message([tool('read'), tool('read', true)], true)} />)

    expect(openPanels(container)).toBe(0)
    const header = [...container.querySelectorAll('button')].find(button =>
      /^Read/.test(button.textContent?.trim() ?? ''),
    )
    fireEvent.click(header!)

    expect(openPanels(container)).toBeGreaterThan(0)
  })
})
