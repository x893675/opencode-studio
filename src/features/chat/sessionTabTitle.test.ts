import { describe, expect, it } from 'vitest'
import type { PaneNode } from '../../store/paneLayoutStore'
import {
  composeTabTitles,
  firstSessionKeyOf,
  namedPaneEntries,
  paneEntries,
  primarySessionKeyOf,
  resolveSessionTabTitle,
  tabMaxWidth,
} from './sessionTabTitle'

const leaf = (id: string, sessionId: string | null): PaneNode => ({ type: 'leaf', id, sessionId })

describe('sessionTabTitle', () => {
  it('returns the first session leaf in pre-order', () => {
    const node: PaneNode = {
      type: 'split',
      id: 'split-1',
      direction: 'horizontal',
      ratio: 0.5,
      first: {
        type: 'split',
        id: 'split-2',
        direction: 'vertical',
        ratio: 0.5,
        first: leaf('pane-1', null),
        second: leaf('pane-2', 'local::b'),
      },
      second: leaf('pane-3', 'local::c'),
    }

    expect(firstSessionKeyOf(node)).toBe('local::b')
  })

  it('returns null when no leaf has a session', () => {
    expect(firstSessionKeyOf(leaf('pane-1', null))).toBeNull()
  })

  it('lists every leaf in pre-order and drops blank panes from the title', () => {
    const node: PaneNode = {
      type: 'split',
      id: 'split-1',
      direction: 'horizontal',
      ratio: 0.5,
      first: leaf('pane-1', 'local::a'),
      second: {
        type: 'split',
        id: 'split-2',
        direction: 'vertical',
        ratio: 0.5,
        first: leaf('pane-2', null),
        second: leaf('pane-3', 'local::c'),
      },
    }

    expect(paneEntries(node).map(entry => entry.paneId)).toEqual(['pane-1', 'pane-2', 'pane-3'])
    expect(namedPaneEntries(node).map(entry => entry.sessionId)).toEqual(['local::a', 'local::c'])
  })

  it('让标题跟随聚焦 pane，聚焦 pane 为空时退回第一个非空会话', () => {
    const layout = {
      root: {
        type: 'split' as const,
        id: 'split-1',
        direction: 'horizontal' as const,
        ratio: 0.5,
        first: leaf('pane-1', 'local::a'),
        second: leaf('pane-2', 'local::b'),
      },
      focusedPaneId: 'pane-2',
      fullscreenPaneId: null,
    }

    expect(primarySessionKeyOf(layout)).toBe('local::b')
    expect(primarySessionKeyOf({ ...layout, focusedPaneId: 'pane-missing' })).toBe('local::a')
    expect(
      primarySessionKeyOf({
        root: {
          type: 'split',
          id: 'split-1',
          direction: 'horizontal',
          ratio: 0.5,
          first: leaf('pane-1', 'local::a'),
          second: leaf('pane-2', null),
        },
        focusedPaneId: 'pane-2',
        fullscreenPaneId: null,
      }),
    ).toBe('local::a')
  })

  it('prefers the live title, then the cached title, then the fallback', () => {
    expect(
      resolveSessionTabTitle({
        sessionKey: 'local::a',
        liveTitle: 'live',
        cachedTitle: 'cached',
        fallback: '新对话',
      }),
    ).toBe('live')

    expect(
      resolveSessionTabTitle({
        sessionKey: 'local::a',
        liveTitle: null,
        cachedTitle: 'cached',
        fallback: '新对话',
      }),
    ).toBe('cached')

    expect(
      resolveSessionTabTitle({
        sessionKey: 'local::a',
        liveTitle: '  ',
        cachedTitle: undefined,
        fallback: '新对话',
      }),
    ).toBe('新对话')
  })

  it('uses the fallback for blank tabs', () => {
    expect(
      resolveSessionTabTitle({ sessionKey: null, liveTitle: 'ignored', cachedTitle: 'ignored', fallback: '新对话' }),
    ).toBe('新对话')
  })

  it('把项目名与全部 pane 标题拼进 aria-label', () => {
    const titles = ['会话A', '会话B']

    expect(composeTabTitles('opencode-studio', titles)).toBe('opencode-studio · 会话A | 会话B')
    expect(composeTabTitles(undefined, ['新对话'])).toBe('新对话')
    expect(composeTabTitles('p', [])).toBe('p · ')
  })

  it('按 pane 数放宽标签宽度并封顶', () => {
    expect(tabMaxWidth(1)).toBe(180)
    expect(tabMaxWidth(2)).toBe(260)
    expect(tabMaxWidth(3)).toBe(320)
    expect(tabMaxWidth(5)).toBe(320)
  })
})
