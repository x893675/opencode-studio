import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import { messageStore } from '../../../store/messageStore'
import type { AssistantMessage } from '../../../types/api/message'
import { InputToolbar } from './InputToolbar'

vi.mock('../chatViewport', () => ({
  useChatViewport: () => ({
    presentation: { surfaceVariant: 'desktop', isCompact: false },
    interaction: {
      mode: 'pointer',
      touchCapable: false,
      sidebarBehavior: 'docked',
      rightPanelBehavior: 'docked',
      bottomPanelBehavior: 'docked',
      outlineInteraction: 'pointer',
      enableCollapsedInputDock: false,
    },
  }),
}))

vi.mock('../../../utils/tauri', () => ({
  isTauri: () => false,
  isTauriMobile: () => false,
  extToMime: () => 'application/octet-stream',
}))

const LIMIT = 200000

function seed(sessionId: string, input: number) {
  const message: AssistantMessage = {
    id: 'a1',
    type: 'assistant',
    agent: 'default',
    model: { id: 'model-1', providerID: 'provider-1' },
    content: [{ type: 'text', text: 'reply' }],
    time: { created: 1 },
    tokens: { input, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  }
  messageStore.setMessages(sessionId, [message])
}

function renderToolbar(overrides: Partial<React.ComponentProps<typeof InputToolbar>> = {}) {
  return render(
    <InputToolbar
      agents={[]}
      onFilesSelected={vi.fn()}
      canSend
      onSend={vi.fn()}
      sessionId="s1"
      contextLimit={LIMIT}
      onOpenContextDetails={vi.fn()}
      {...overrides}
    />,
  )
}

describe('InputToolbar 上下文占用', () => {
  beforeEach(() => {
    messageStore.clearAll()
  })

  it('上下文环显示在附件按钮左侧', () => {
    seed('s1', 20000)
    renderToolbar()

    const meter = screen.getByRole('button', { name: i18n.t('chat:inputFooter.contextUsage', { percent: 10 }) })
    const attach = screen.getByRole('button', { name: i18n.t('chat:inputToolbar.attachFile') })

    // 环在附件之前（DOCUMENT_POSITION_FOLLOWING = 附件跟在环后面）
    expect(meter.compareDocumentPosition(attach) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('点击上下文环打开详情', () => {
    seed('s1', 20000)
    const onOpenContextDetails = vi.fn()
    renderToolbar({ onOpenContextDetails })

    fireEvent.click(screen.getByRole('button', { name: i18n.t('chat:inputFooter.contextUsage', { percent: 10 }) }))

    expect(onOpenContextDetails).toHaveBeenCalledTimes(1)
  })

  it('没有会话消息时不渲染', () => {
    renderToolbar()

    expect(screen.queryByRole('button', { name: /上下文用量/ })).not.toBeInTheDocument()
  })

  it('未提供详情回调时不出现上下文环', () => {
    seed('s1', 20000)
    renderToolbar({ onOpenContextDetails: undefined })

    expect(screen.queryByRole('button', { name: /上下文用量/ })).not.toBeInTheDocument()
  })

  it('只留环，不显示百分比文字', () => {
    seed('s1', 20000)
    renderToolbar()

    const meter = screen.getByRole('button', { name: i18n.t('chat:inputFooter.contextUsage', { percent: 10 }) })
    expect(meter).toHaveTextContent('')
    expect(meter.querySelector('svg')).not.toBeNull()
  })
})
