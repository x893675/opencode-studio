import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  RELEASES_API_URL,
  RELEASES_PAGE_URL,
  UpdateStore,
  compareVersions,
  hasUpdateAvailable,
  shouldShowUpdateToast,
} from './updateStore'

describe('updateStore helpers', () => {
  it('uses the fork repository as the update source', () => {
    expect(RELEASES_API_URL).toBe('https://api.github.com/repos/x893675/opencode-studio/releases/latest')
    expect(RELEASES_PAGE_URL).toBe('https://github.com/x893675/opencode-studio/releases/latest')
  })

  it('compares versions with optional v prefix', () => {
    expect(compareVersions('v0.5.2', '0.5.1')).toBeGreaterThan(0)
    expect(compareVersions('0.5.1', 'v0.5.1')).toBe(0)
    expect(compareVersions('0.5', '0.5.1')).toBeLessThan(0)
  })

  it('detects whether an update toast should be shown', () => {
    const baseState = {
      currentVersion: '0.5.1',
      latestRelease: {
        version: '0.5.2',
        tagName: 'v0.5.2',
        url: 'https://example.com',
        publishedAt: null,
        name: null,
      },
      lastCheckedAt: Date.now(),
      dismissedVersion: null,
      hiddenToastVersion: null,
      checking: false,
      error: null,
    }

    expect(hasUpdateAvailable(baseState)).toBe(true)
    expect(shouldShowUpdateToast(baseState)).toBe(true)
    expect(shouldShowUpdateToast({ ...baseState, hiddenToastVersion: '0.5.2' })).toBe(false)
    expect(shouldShowUpdateToast({ ...baseState, dismissedVersion: '0.5.2' })).toBe(false)
  })
})

describe('UpdateStore', () => {
  it('保留开发版本中的 commit，更新比较只使用基础版本', () => {
    const store = new UpdateStore('0.7.30-dev.abcdef1')
    expect(store.getSnapshot().currentVersion).toBe('0.7.30-dev.abcdef1')
    expect(compareVersions('0.7.30', store.getSnapshot().currentVersion)).toBe(0)
    expect(compareVersions('0.7.31', store.getSnapshot().currentVersion)).toBeGreaterThan(0)
  })
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('loads the latest release and persists dismissal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          tag_name: 'v0.5.2',
          html_url: 'https://github.com/x893675/opencode-studio/releases/tag/v0.5.2',
          published_at: '2026-04-15T00:00:00Z',
          name: 'OpenCode Studio v0.5.2',
        }),
      }),
    )

    const store = new UpdateStore('0.5.1')
    await store.checkForUpdates({ force: true })

    expect(fetch).toHaveBeenCalledWith(RELEASES_API_URL, expect.any(Object))
    expect(store.getSnapshot().latestRelease?.version).toBe('0.5.2')
    expect(hasUpdateAvailable(store.getSnapshot())).toBe(true)

    store.dismissCurrentVersion()

    expect(store.getSnapshot().dismissedVersion).toBe('0.5.2')
    expect(shouldShowUpdateToast(store.getSnapshot())).toBe(false)
    expect(localStorage.getItem('opencode:update-check')).toContain('0.5.2')
  })
})
