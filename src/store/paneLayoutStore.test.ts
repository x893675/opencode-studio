import { beforeEach, describe, expect, it } from 'vitest'
import { paneLayoutStore } from './paneLayoutStore'

describe('paneLayoutStore', () => {
  beforeEach(() => {
    paneLayoutStore.reset()
  })

  it('focuses the sibling subtree when closing the focused pane', () => {
    const firstPaneId = paneLayoutStore.getFocusedPaneId()
    expect(firstPaneId).not.toBeNull()

    paneLayoutStore.setFocusedSession('session-a')
    const paneB = paneLayoutStore.splitPane(firstPaneId!, 'horizontal', 'session-b')
    expect(paneB).not.toBeNull()

    const paneC = paneLayoutStore.splitPane(paneB!, 'vertical', 'session-c')
    expect(paneC).not.toBeNull()

    paneLayoutStore.focusPane(paneC!)
    paneLayoutStore.closePane(paneC!)

    expect(paneLayoutStore.getFocusedPaneId()).toBe(paneB)
    expect(paneLayoutStore.getFocusedSessionId()).toBe('session-b')
  })

  it('round-trips a layout through getLayout/setLayout', () => {
    const rootPaneId = paneLayoutStore.getFocusedPaneId()!
    paneLayoutStore.setFocusedSession('session-a')
    const paneB = paneLayoutStore.splitPane(rootPaneId, 'vertical', null)!
    paneLayoutStore.setRatio(paneLayoutStore.getRoot().id, 0.35)
    paneLayoutStore.enterPaneFullscreen(paneB)

    const snapshot = paneLayoutStore.getLayout()

    paneLayoutStore.reset()
    paneLayoutStore.setLayout(snapshot)

    const restored = paneLayoutStore.getLayout()
    expect(restored).toEqual(snapshot)
    expect(paneLayoutStore.getFocusedPaneId()).toBe(paneB)
    expect(paneLayoutStore.getFullscreenPaneId()).toBe(paneB)
    expect(paneLayoutStore.getSnapshot().paneCount).toBe(2)
  })

  it('keeps pane ids monotonic across reset (no id reuse between tabs)', () => {
    const firstId = paneLayoutStore.getFocusedPaneId()!
    const layoutA = paneLayoutStore.getLayout()

    paneLayoutStore.reset()
    const secondId = paneLayoutStore.getFocusedPaneId()!

    expect(secondId).not.toBe(firstId)

    // 恢复旧标签的 id 后继续拆分，新 pane 不能与既有 id 撞车
    paneLayoutStore.setLayout(layoutA)
    const created = paneLayoutStore.splitPane(firstId, 'horizontal', null)!
    expect(created).not.toBe(firstId)
    expect(created).not.toBe(secondId)
  })

  it('creates detached single-pane layouts with unique pane ids', () => {
    const a = paneLayoutStore.createPaneLayout('session-a')
    const b = paneLayoutStore.createPaneLayout(null)

    expect(a.root.type).toBe('leaf')
    expect(a.focusedPaneId).toBe(a.root.id)
    expect(b.root.id).not.toBe(a.root.id)
    // 不改变当前活动布局
    expect(paneLayoutStore.getLayout()).not.toEqual(a)
  })

  it('remaps persisted pane ids to fresh ones and keeps the tree shape', () => {
    const persisted = {
      root: {
        type: 'split' as const,
        id: 'split-abc',
        direction: 'horizontal' as const,
        ratio: 0.3,
        first: { type: 'leaf' as const, id: 'pane-old-1', sessionId: 'local::a' },
        second: { type: 'leaf' as const, id: 'pane-old-2', sessionId: 'local::b' },
      },
      focusedPaneId: 'pane-old-2',
      fullscreenPaneId: 'pane-old-1',
    }

    const remapped = paneLayoutStore.remapLayoutIds(persisted)

    expect(remapped.root.type).toBe('split')
    if (remapped.root.type !== 'split') return
    expect(remapped.root.first).toMatchObject({ sessionId: 'local::a' })
    expect(remapped.root.second).toMatchObject({ sessionId: 'local::b' })
    expect(remapped.root.first.id).not.toBe('pane-old-1')
    expect(remapped.root.second.id).not.toBe('pane-old-2')
    expect(remapped.root.ratio).toBe(0.3)
    expect(remapped.root.id).toBe('split-abc')
    // 焦点 / 全屏引用跟着重排到新 id
    expect(remapped.focusedPaneId).toBe(remapped.root.second.id)
    expect(remapped.fullscreenPaneId).toBe(remapped.root.first.id)
  })

  it('drops focus references that are not in the persisted tree', () => {
    const remapped = paneLayoutStore.remapLayoutIds({
      root: { type: 'leaf', id: 'pane-old', sessionId: null },
      focusedPaneId: 'pane-missing',
      fullscreenPaneId: 'pane-missing',
    })

    expect(remapped.focusedPaneId).toBeNull()
    expect(remapped.fullscreenPaneId).toBeNull()
  })
})
