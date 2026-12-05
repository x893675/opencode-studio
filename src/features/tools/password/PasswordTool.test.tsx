import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import i18n from '../../../i18n'
import { PasswordTool } from './PasswordTool'

beforeAll(async () => {
  await i18n.changeLanguage('zh-CN')
})

describe('PasswordTool', () => {
  it('keeps every mode mounted so switching back preserves the generated value', () => {
    const { container } = render(<PasswordTool />)

    const passwordOutput = container.querySelector('[data-password-output]')
    expect(passwordOutput?.textContent?.length).toBeGreaterThan(8)
    const initial = passwordOutput?.textContent

    fireEvent.click(screen.getByRole('radio', { name: '随机密钥' }))
    // 另外两个面板只是隐藏，没有卸载
    expect(container.querySelectorAll('[hidden]')).toHaveLength(2)
    expect(container.querySelector('[data-secret-output]')?.textContent).toMatch(/^[A-Za-z0-9+/=]+$/)

    fireEvent.click(screen.getByRole('radio', { name: '密码' }))
    expect(container.querySelector('[data-password-output]')?.textContent).toBe(initial)
  })

  it('marks the active mode for assistive tech', () => {
    render(<PasswordTool />)

    expect(screen.getByRole('radio', { name: '密码' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'SSH 密钥对' })).toHaveAttribute('aria-checked', 'false')
  })
})
