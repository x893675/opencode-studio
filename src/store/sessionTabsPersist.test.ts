import { describe, expect, it } from 'vitest'
import { parsePersistedSessionTabs, serializeSessionTabs } from './sessionTabsPersist'
import type { PaneLayoutState } from './paneLayoutStore'
import type { PersistedChatTab, PersistedTab } from './sessionTabsPersist'

const layout: PaneLayoutState = {
  root: { type: 'leaf', id: 'pane-1', sessionId: 'local::a' },
  focusedPaneId: 'pane-1',
  fullscreenPaneId: null,
}

function chatTabOf(tab: PersistedTab | undefined): PersistedChatTab {
  if (!tab || tab.kind !== 'chat') throw new Error('expected a chat tab')
  return tab
}

describe('sessionTabsPersist', () => {
  it('round-trips tabs and the active index', () => {
    const raw = serializeSessionTabs(
      [{ kind: 'chat', layout, context: { serverId: 'local', directory: '/repo' } }],
      0,
    )
    const parsed = parsePersistedSessionTabs(raw)

    expect(parsed?.activeIndex).toBe(0)
    expect(parsed?.tabs).toHaveLength(1)
    expect(chatTabOf(parsed?.tabs[0]).layout.root).toEqual({ type: 'leaf', id: 'pane-1', sessionId: 'local::a' })
    expect(chatTabOf(parsed?.tabs[0]).context).toEqual({ serverId: 'local', directory: '/repo' })
  })

  it('round-trips the tab projectId and tolerates its absence', () => {
    const withProject = parsePersistedSessionTabs(
      serializeSessionTabs(
        [{ kind: 'chat', layout, context: { serverId: 'local', directory: '/repo', projectId: 'proj-a' } }],
        0,
      ),
    )
    expect(chatTabOf(withProject?.tabs[0]).context.projectId).toBe('proj-a')

    const legacy = parsePersistedSessionTabs(
      JSON.stringify({
        version: 1,
        activeIndex: 0,
        tabs: [{ layout, context: { serverId: 'local', directory: '/repo' } }],
      }),
    )
    expect(chatTabOf(legacy?.tabs[0]).context.projectId).toBeUndefined()
  })

  it('rejects missing or unparsable payloads', () => {
    expect(parsePersistedSessionTabs(null)).toBeNull()
    expect(parsePersistedSessionTabs('')).toBeNull()
    expect(parsePersistedSessionTabs('not-json')).toBeNull()
    expect(parsePersistedSessionTabs(JSON.stringify({ version: 99, tabs: [] }))).toBeNull()
    expect(parsePersistedSessionTabs(JSON.stringify({ version: 1, tabs: [] }))).toBeNull()
    expect(parsePersistedSessionTabs(JSON.stringify({ version: 1, tabs: [{ layout: {} }] }))).toBeNull()
  })

  it('drops only the broken tab and clamps the active index', () => {
    const raw = JSON.stringify({
      version: 1,
      activeIndex: 7,
      tabs: [
        { layout, context: { serverId: 'local' } },
        { layout: { root: { type: 'leaf' } }, context: { serverId: 'local' } },
      ],
    })

    const parsed = parsePersistedSessionTabs(raw)

    expect(parsed?.tabs).toHaveLength(1)
    expect(parsed?.activeIndex).toBe(0)
  })

  it('keeps -1 as the start screen marker', () => {
    const raw = JSON.stringify({
      version: 1,
      activeIndex: -1,
      tabs: [{ layout, context: { serverId: 'local' } }],
    })

    expect(parsePersistedSessionTabs(raw)?.activeIndex).toBe(-1)
  })

  it('clamps split ratios into the supported range', () => {
    const raw = JSON.stringify({
      version: 1,
      activeIndex: 0,
      tabs: [
        {
          layout: {
            root: {
              type: 'split',
              id: 'split-1',
              direction: 'horizontal',
              ratio: 0.99,
              first: { type: 'leaf', id: 'pane-1', sessionId: null },
              second: { type: 'leaf', id: 'pane-2', sessionId: 'local::b' },
            },
            focusedPaneId: 'pane-2',
            fullscreenPaneId: 'missing',
          },
          context: { serverId: 'local' },
        },
      ],
    })

    const parsed = parsePersistedSessionTabs(raw)
    const root = chatTabOf(parsed?.tabs[0]).layout.root

    expect(root?.type).toBe('split')
    if (root?.type === 'split') expect(root.ratio).toBe(0.85)
    expect(chatTabOf(parsed?.tabs[0]).layout.fullscreenPaneId).toBe('missing')
  })

  it('caps the restored tab count', () => {
    const tabs = Array.from({ length: 40 }, () => ({
      kind: 'chat' as const,
      layout,
      context: { serverId: 'local' },
    }))
    const parsed = parsePersistedSessionTabs(serializeSessionTabs(tabs, 39))

    expect(parsed?.tabs).toHaveLength(24)
    expect(parsed?.activeIndex).toBe(23)
  })
})

describe('sessionTabsPersist tool tabs', () => {
  it('round-trips a tool tab', () => {
    const raw = serializeSessionTabs(
      [
        { kind: 'chat', layout, context: { serverId: 'local' } },
        { kind: 'tool', toolId: 'timestamp' },
      ],
      1,
    )
    const parsed = parsePersistedSessionTabs(raw)

    expect(parsed?.tabs).toHaveLength(2)
    expect(parsed?.tabs[1]).toEqual({ kind: 'tool', toolId: 'timestamp' })
    expect(parsed?.activeIndex).toBe(1)
  })

  it('upgrades v1 payloads without a kind field', () => {
    const raw = JSON.stringify({
      version: 1,
      activeIndex: 0,
      tabs: [{ layout, context: { serverId: 'local' } }],
    })
    const parsed = parsePersistedSessionTabs(raw)

    expect(parsed?.tabs[0].kind).toBe('chat')
    expect(chatTabOf(parsed?.tabs[0]).layout).toEqual(layout)
  })

  it('drops unknown tool ids', () => {
    const parsed = parsePersistedSessionTabs(
      JSON.stringify({
        version: 2,
        activeIndex: 0,
        tabs: [{ kind: 'tool', toolId: 'not-a-tool' }],
      }),
    )
    expect(parsed).toBeNull()
  })

  it('drops duplicate tool tabs', () => {
    const parsed = parsePersistedSessionTabs(
      JSON.stringify({
        version: 2,
        activeIndex: 0,
        tabs: [
          { kind: 'tool', toolId: 'password' },
          { kind: 'tool', toolId: 'password' },
        ],
      }),
    )
    expect(parsed?.tabs).toHaveLength(1)
  })

  it('rejects unknown versions', () => {
    expect(
      parsePersistedSessionTabs(JSON.stringify({ version: 99, activeIndex: 0, tabs: [{ kind: 'tool', toolId: 'format' }] })),
    ).toBeNull()
  })
})
