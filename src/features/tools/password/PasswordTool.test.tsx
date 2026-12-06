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

  it('lets the length field be cleared without snapping back to 0', () => {
    const { container } = render(<PasswordTool />)

    const length = screen.getByLabelText('密码长度') as HTMLInputElement
    expect(length.type).toBe('text')
    const before = container.querySelector('[data-password-output]')?.textContent

    fireEvent.change(length, { target: { value: '' } })
    expect(length.value).toBe('')
    expect(container.querySelector('[data-password-output]')?.textContent).toBe(before)

    // 接着输入才生效，不会留下前导 0
    fireEvent.change(length, { target: { value: '24' } })
    expect(length.value).toBe('24')
    expect(container.querySelector('[data-password-output]')?.textContent).toHaveLength(24)
  })
})
