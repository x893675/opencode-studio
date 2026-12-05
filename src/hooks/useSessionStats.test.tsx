import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistantMessage, SessionMessage, UserMessage } from '../api/types'
import { messageStore } from '../store/messageStore'
import { useSessionStats } from './useSessionStats'

vi.mock('../store/paneLayoutStore', () => ({
  paneLayoutStore: {
    getFocusedSessionId: vi.fn(() => 'session-1'),
    subscribe: vi.fn(() => vi.fn()),
  },
}))

// ============================================
// v2 变更说明
//
// 本文件原先用 v1 的 `{ info, parts }` 夹具。v2 中：
//   - 消息自带 content，store.setMessages 接收**原生消息**
//   - 「压缩」从 v1 的 part 提升为**独立消息类型** `type: 'compaction'`
//     （sessionStatsCompute 见到它之后放弃服务端 tokens，改用本地重新估算）
// ============================================

const SESSION = 'session-1'

function createUserMessage(id: string, created: number, text: string): UserMessage {
  return { id, type: 'user', time: { created }, text }
}

function createAssistantMessage(
  id: string,
  created: number,
  text: string,
  tokens?: AssistantMessage['tokens'],
): AssistantMessage {
  return {
    id,
    type: 'assistant',
    agent: 'default',
    model: { id: 'model-1', providerID: 'provider-1' },
    content: [{ type: 'text', text }],
    time: { created },
    ...(tokens ? { tokens } : {}),
  }
}

function createCompactionMessage(id: string, created: number): SessionMessage {
  return {
    id,
    type: 'compaction',
    status: 'completed',
    reason: 'auto',
    summary: 'short summary',
    time: { created },
  } as SessionMessage
}

async function flushFrames(): Promise<void> {
  await act(async () => {
    await new Promise(resolve => requestAnimationFrame(resolve))
  })
}

describe('useSessionStats', () => {
  beforeEach(() => {
    messageStore.clearAll()
  })

  it('returns estimated context after a compaction turn', async () => {
    messageStore.setMessages('session-1', [
      createUserMessage('user-1', 1, 'hello world'),
      createAssistantMessage('assistant-1', 2, 'long reply', {
        input: 12000,
        output: 800,
        reasoning: 200,
        cache: { read: 0, write: 0 },
      }),
      // 压缩之后应该放弃服务端 tokens，改用重新估算
      createCompactionMessage('compaction-1', 3),
    ])

    await flushFrames()

    const { result } = renderHook(() => useSessionStats(200000))

    expect(result.current.contextEstimated).toBe(true)
    expect(result.current.contextUsed).toBeLessThan(12000)
    expect(result.current.contextUsed).toBeGreaterThan(0)
  })

  it('总费用取服务端会话级累计值，不按已加载消息求和', async () => {
    // 首屏只加载了尾部一条消息，本地点出来只有 $0.5；服务端整段会话是 $154.42
    const tail = createAssistantMessage('assistant-1', 1, 'tail only', {
      input: 100,
      output: 20,
      reasoning: 0,
      cache: { read: 0, write: 0 },
    })
    tail.cost = 0.5
    messageStore.setMessages(SESSION, [tail])
    messageStore.handleUsageUpdated({
      sessionID: SESSION,
      cost: 154.42,
      tokens: { input: 1, output: 2, reasoning: 0, cache: { read: 0, write: 0 } },
    })
    await flushFrames()

    const { result } = renderHook(() => useSessionStats(200000, SESSION))

    expect(result.current.totalCost).toBe(154.42)
    // 上下文占用仍然按消息算，不受影响
    expect(result.current.contextUsed).toBe(120)
  })

  it('还没有会话级用量时退回消息累加', async () => {
    const tail = createAssistantMessage('assistant-1', 1, 'tail only', {
      input: 100,
      output: 20,
      reasoning: 0,
      cache: { read: 0, write: 0 },
    })
    tail.cost = 0.5
    messageStore.setMessages(SESSION, [tail])
    await flushFrames()

    const { result } = renderHook(() => useSessionStats(200000, SESSION))

    expect(result.current.totalCost).toBe(0.5)
  })

  it('reuses the same stats object when numeric fields do not change', async () => {
    messageStore.setMessages('session-1', [
      createAssistantMessage('assistant-1', 1, 'one', {
        input: 100,
        output: 20,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ])
    await flushFrames()

    const { result, rerender } = renderHook(() => useSessionStats(200000))
    const first = result.current
    rerender()
    expect(result.current).toBe(first)
  })

  it('指定 sessionId 时读该会话，不再跟随 focused session', async () => {
    messageStore.setMessages('session-1', [
      createAssistantMessage('assistant-1', 1, 'focused', {
        input: 100,
        output: 20,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ])
    messageStore.setMessages('session-2', [
      createAssistantMessage('assistant-2', 1, 'other pane', {
        input: 50000,
        output: 4000,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ])
    await flushFrames()

    const { result } = renderHook(() => useSessionStats(200000, 'session-2'))

    expect(result.current.contextUsed).toBe(54000)
  })

  it('未指定 sessionId 时保持跟随 focused session', async () => {
    messageStore.setMessages('session-1', [
      createAssistantMessage('assistant-1', 1, 'focused', {
        input: 800,
        output: 200,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ])
    messageStore.setMessages('session-2', [
      createAssistantMessage('assistant-2', 1, 'other pane', {
        input: 50000,
        output: 4000,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ])
    await flushFrames()

    const { result } = renderHook(() => useSessionStats(200000))

    expect(result.current.contextUsed).toBe(1000)
  })

  it('显式传 null（新会话）时不回落到 focused 的用量', async () => {
    messageStore.setMessages('session-1', [
      createAssistantMessage('assistant-1', 1, 'focused', {
        input: 800,
        output: 200,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ])
    await flushFrames()

    const { result } = renderHook(() => useSessionStats(200000, null))

    expect(result.current.contextUsed).toBe(0)
  })
})
