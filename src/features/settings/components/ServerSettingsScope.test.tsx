import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import { ServerSettingsScope } from './ServerSettingsScope'

const scope = vi.hoisted(() => ({
  servers: [
    { id: 'a', name: 'Server A', url: 'https://a.example.com' },
    { id: 'b', name: 'Server B', url: 'https://b.example.com' },
  ],
  activeServer: null as { id: string; name: string; url: string } | null,
  setActiveServer: vi.fn(),
}))

vi.mock('../../../hooks/useServerStore', () => ({ useServerStore: () => scope }))

function Form({ serverId }: { serverId: string }) {
  const [value, setValue] = useState('')
  return <input aria-label={serverId} value={value} onChange={event => setValue(event.target.value)} />
}

describe('ServerSettingsScope', () => {
  beforeEach(() => {
    scope.activeServer = scope.servers[0]
    scope.setActiveServer.mockClear()
  })

  it('显示服务器名称、地址，并通过选择器切换当前服务器', () => {
    const { container } = render(<ServerSettingsScope>{serverId => <Form serverId={serverId} />}</ServerSettingsScope>)
    const select = screen.getByRole('button', { name: i18n.t('settings:serverScope.label') })
    expect(container.querySelector('select')).toBeNull()
    expect(select).toHaveTextContent('Server A')
    expect(screen.getByText('https://a.example.com')).toBeInTheDocument()
    fireEvent.click(select)
    expect(screen.getByRole('menuitemradio', { name: /Server A/ })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Server B/ }))
    expect(scope.setActiveServer).toHaveBeenCalledWith('b')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('切换服务后清理旧服务的表单状态', () => {
    const children = (serverId: string) => <Form serverId={serverId} />
    const { rerender } = render(<ServerSettingsScope>{children}</ServerSettingsScope>)
    fireEvent.change(screen.getByRole('textbox', { name: 'a' }), { target: { value: 'old credential' } })
    scope.activeServer = scope.servers[1]
    rerender(<ServerSettingsScope>{children}</ServerSettingsScope>)
    expect(screen.getByRole('textbox', { name: 'b' })).toHaveValue('')
    expect(screen.getByText('https://b.example.com')).toBeInTheDocument()
  })

  it('没有服务器时不显示可修改的配置', () => {
    scope.activeServer = null
    const children = vi.fn()
    render(<ServerSettingsScope>{children}</ServerSettingsScope>)
    expect(screen.getByRole('button')).toBeDisabled()
    expect(children).not.toHaveBeenCalled()
  })
})
