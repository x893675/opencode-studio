import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('settingsBackup', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.resetModules()
  })

  it('exports settings as module snapshots', async () => {
    localStorage.setItem('theme-preset', 'claude')
    localStorage.setItem('theme-mode', 'dark')
    localStorage.setItem('opencode-sidebar-expanded', 'false')
    localStorage.setItem('opencode-right-panel-width', '512')
    localStorage.setItem('notifications-enabled', 'true')
    localStorage.setItem('opencode:toast-enabled', 'false')
    localStorage.setItem('srv:local:last-directory', '/workspace/project')
    localStorage.setItem('srv:local:opencode-auto-approve-enabled', 'true')

    const { exportSettingsBackup } = await import('./settingsBackup')
    const { data, fileName } = await exportSettingsBackup()
    const backup = JSON.parse(new TextDecoder().decode(data)) as {
      app: string
      schemaVersion: number
      modules: Record<string, unknown>
    }

    expect(backup.app).toBe('OpenCode Studio')
    expect(fileName).toMatch(/^opencode-studio-settings-backup-.*\.json$/)
    expect(backup.schemaVersion).toBe(2)
    expect((backup.modules.theme as { presetId: string }).presetId).toBe('claude')
    expect((backup.modules.layout as { rightPanelWidth: number }).rightPanelWidth).toBe(512)
    expect((backup.modules.notifications as { browserNotificationsEnabled: boolean }).browserNotificationsEnabled).toBe(
      true,
    )
    expect(
      (backup.modules.perServerStorage as { entries: Record<string, string> }).entries['srv:local:last-directory'],
    ).toBe('/workspace/project')
  })

  it('restores settings from OpenCode Studio module snapshots', async () => {
    localStorage.setItem('theme-preset', 'claude')
    localStorage.setItem('theme-mode', 'dark')
    localStorage.setItem('opencode-sidebar-expanded', 'false')
    localStorage.setItem('opencode-right-panel-width', '512')
    localStorage.setItem('notifications-enabled', 'true')
    localStorage.setItem('opencode:toast-enabled', 'false')
    localStorage.setItem('srv:local:last-directory', '/workspace/project')
    localStorage.setItem('srv:local:opencode-auto-approve-enabled', 'true')
    localStorage.setItem('ui-font-family', "'Inter', sans-serif")
    localStorage.setItem('code-font-family', "'JetBrains Mono', monospace")

    const { exportSettingsBackup, importSettingsBackup } = await import('./settingsBackup')
    const { data, fileName } = await exportSettingsBackup()
    const backup = JSON.parse(new TextDecoder().decode(data))
    backup.app = 'OpenCode Studio'
    const file = new File([JSON.stringify(backup)], fileName, { type: 'application/json' })

    localStorage.clear()
    sessionStorage.clear()

    await importSettingsBackup(file)

    expect(localStorage.getItem('theme-preset')).toBe('claude')
    expect(localStorage.getItem('theme-mode')).toBe('dark')
    expect(localStorage.getItem('opencode-sidebar-expanded')).toBe('false')
    expect(localStorage.getItem('opencode-right-panel-width')).toBe('512')
    expect(localStorage.getItem('notifications-enabled')).toBe('true')
    expect(localStorage.getItem('srv:local:last-directory')).toBe('/workspace/project')
    expect(localStorage.getItem('srv:local:opencode-auto-approve-enabled')).toBe('true')
    expect(localStorage.getItem('opencode:toast-enabled')).toBe('false')
    expect(localStorage.getItem('ui-font-family')).toBe("'Inter', sans-serif")
    expect(localStorage.getItem('code-font-family')).toBe("'JetBrains Mono', monospace")
    expect(sessionStorage.getItem('opencode-active-server')).toBe('local')
  })

  it('rejects backups with a different application identifier', async () => {
    const { exportSettingsBackup, importSettingsBackup } = await import('./settingsBackup')
    const { data, fileName } = await exportSettingsBackup()
    const backup = JSON.parse(new TextDecoder().decode(data))
    backup.app = 'Other App'
    const file = new File([JSON.stringify(backup)], fileName, { type: 'application/json' })

    await expect(importSettingsBackup(file)).rejects.toThrow('Unsupported backup format')
  })
})
