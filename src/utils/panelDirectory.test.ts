import { describe, expect, it } from 'vitest'
import { resolvePanelDirectory } from './panelDirectory'

describe('resolvePanelDirectory', () => {
  it('binds to the focused session directory', () => {
    expect(
      resolvePanelDirectory({
        sessionDirectory: '/repo/a',
        tabDirectory: '/repo/tab',
        globalDirectory: '/repo/global',
        isChatTab: true,
        hasSession: true,
      }),
    ).toEqual({ directory: '/repo/a', source: 'session' })
  })

  it('falls back to the tab context while session metadata is still loading', () => {
    expect(
      resolvePanelDirectory({
        tabDirectory: '/repo/tab',
        globalDirectory: '/repo/global',
        isChatTab: true,
        hasSession: true,
      }),
    ).toEqual({ directory: '/repo/tab', source: 'tab' })
  })

  it('never borrows the global directory when a session has no directory', () => {
    expect(
      resolvePanelDirectory({
        globalDirectory: '/other/project',
        isChatTab: true,
        hasSession: true,
      }),
    ).toEqual({ source: 'none' })
  })

  it('uses the global directory for tool tabs', () => {
    expect(
      resolvePanelDirectory({
        globalDirectory: '/other/project',
        isChatTab: false,
        hasSession: false,
      }),
    ).toEqual({ directory: '/other/project', source: 'global' })
  })

  it('uses the tab directory for an empty chat tab before the global one', () => {
    expect(
      resolvePanelDirectory({
        tabDirectory: '/repo/tab',
        globalDirectory: '/other/project',
        isChatTab: true,
        hasSession: false,
      }),
    ).toEqual({ directory: '/repo/tab', source: 'tab' })
  })

  it('treats blank strings as missing', () => {
    expect(
      resolvePanelDirectory({
        sessionDirectory: '   ',
        tabDirectory: '',
        globalDirectory: '/other/project',
        isChatTab: true,
        hasSession: true,
      }),
    ).toEqual({ source: 'none' })
  })

  it('returns none when nothing is available', () => {
    expect(resolvePanelDirectory({ isChatTab: false, hasSession: false })).toEqual({ source: 'none' })
  })
})
