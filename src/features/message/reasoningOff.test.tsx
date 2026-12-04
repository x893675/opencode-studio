import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MessageRenderer } from './MessageRenderer'
import type { AssistantContent, AssistantMessage } from '../../types/api/message'

vi.mock('motion/mini', () => ({ animate: () => Promise.resolve() }))

vi.mock('../../hooks/useInputCapabilities', () => ({
  useInputCapabilities: () => ({ preferTouchUi: false, canHover: true, hasCoarsePointer: false, hasTouch: false }),
}))

vi.mock('../../hooks/useTheme', () => ({
  useTheme: () => ({
    collapseUserMessages: false,
    renderUserMarkdown: false,
    stepFinishDisplay: {
      latestOnly: true,
      turnDuration: false,
      tokens: true,
      cache: true,
      cost: true,
      duration: true,
      agent: false,
      model: false,
      completedAt: false,
    },
    completedAtFormat: 'time',
    actionsOnLatestAssistantOnly: true,
    descriptiveToolSteps: true,
    inlineToolRequests: true,
    immersiveMode: true,
    compactInlinePermission: true,
    processCollapseEnabled: false,
    reasoningDisplayMode: 'off',
  }),
}))

vi.mock('../../components/MarkdownRenderer', () => ({
  MarkdownRenderer: ({ content }: { content: string }) => <div>{content}</div>,
}))

vi.mock('../../components/ui', async importOriginal => ({
  ...(await importOriginal<typeof import('../../components/ui')>()),
  CopyButton: () => null,
  SmoothHeight: ({ children }: { children: ReactNode }) => <>{children}</>,
}))

function assistant(content: AssistantContent[]): AssistantMessage {
  return {
    type: 'assistant',
    id: 'a1',
    agent: 'build',
    model: { id: 'm', providerID: 'p' },
    content,
    time: { created: 1, completed: 10 },
  } as AssistantMessage
}

const reasoning: AssistantContent = { type: 'reasoning', text: '隐藏的思考', time: { created: 1, completed: 5 } }

describe('思考过程显示：关闭', () => {
  it('只含推理的消息不渲染任何节点（不留空壳和间距）', () => {
    const { container } = render(<MessageRenderer message={assistant([reasoning])} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('推理与正文并存时只显示正文', () => {
    render(<MessageRenderer message={assistant([reasoning, { type: 'text', text: '答案' }])} />)

    expect(screen.queryByText('隐藏的思考')).not.toBeInTheDocument()
    expect(screen.getByText('答案')).toBeInTheDocument()
  })
})
