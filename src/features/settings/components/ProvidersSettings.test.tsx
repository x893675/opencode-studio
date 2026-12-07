import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import { ProvidersSettings } from './ProvidersSettings'

const mocks = vi.hoisted(() => ({
  useModels: vi.fn(),
  getIntegrations: vi.fn(),
  removeCredential: vi.fn(),
  refreshModels: vi.fn(),
  dialog: vi.fn(),
}))

vi.mock('../../../hooks', () => ({ useModels: mocks.useModels }))
vi.mock('../../../api', () => ({ getIntegrations: mocks.getIntegrations }))
vi.mock('../../../api/credential', () => ({ removeCredential: mocks.removeCredential }))
vi.mock('../../../hooks/useModels', () => ({ refreshModels: mocks.refreshModels }))
vi.mock('./ProviderConnectDialog', () => ({ ProviderConnectDialog: mocks.dialog }))

describe('ProvidersSettings server scope', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.useModels.mockReturnValue({ providers: [{ id: 'openai', name: 'OpenAI' }], isLoading: false })
    mocks.getIntegrations.mockResolvedValue([
      { id: 'openai', name: 'OpenAI', connections: [{ type: 'credential', id: 'credential-a', method: 'api' }] },
    ])
    mocks.removeCredential.mockResolvedValue(undefined)
    mocks.refreshModels.mockResolvedValue(undefined)
    mocks.dialog.mockReturnValue(null)
  })

  it('列表、断开凭据、刷新与连接对话框都绑定指定服务器', async () => {
    render(<ProvidersSettings serverId="server-a" />)
    expect(mocks.useModels).toHaveBeenCalledWith('server-a')
    expect(mocks.getIntegrations).toHaveBeenCalledWith(undefined, 'server-a')
    fireEvent.click(await screen.findByRole('button', { name: i18n.t('settings:providers.disconnect') }))
    await waitFor(() => expect(mocks.removeCredential).toHaveBeenCalledWith('credential-a', 'server-a'))
    await waitFor(() => expect(mocks.refreshModels).toHaveBeenCalledWith('server-a'))
    fireEvent.click(screen.getByRole('button', { name: i18n.t('settings:providerConnect.title') }))
    expect(mocks.dialog.mock.lastCall?.[0]).toMatchObject({ isOpen: true, serverId: 'server-a' })
  })
})
