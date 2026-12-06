import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import i18n from '../../../i18n'
import { FormatTool } from './FormatTool'

beforeAll(async () => {
  await i18n.changeLanguage('zh-CN')
})

function groups() {
  return {
    source: screen.getByRole('radiogroup', { name: '源格式' }),
    target: screen.getByRole('radiogroup', { name: '目标格式' }),
  }
}

describe('FormatTool', () => {
  it('keeps the format pickers in the panel headers with no native select', () => {
    const { container } = render(<FormatTool />)

    expect(container.querySelector('select')).toBeNull()
    const { source, target } = groups()
    // 4 个来源选项（自动 + 3 种格式），3 个目标选项
    expect(within(source).getAllByRole('radio')).toHaveLength(4)
    expect(within(target).getAllByRole('radio')).toHaveLength(3)
    expect(within(source).getByRole('radio', { name: '自动' })).toHaveAttribute('aria-checked', 'true')
    expect(within(target).getByRole('radio', { name: 'JSON' })).toHaveAttribute('aria-checked', 'true')
  })

  it('shows the sniffed format next to the source picker while on auto', () => {
    const { container } = render(<FormatTool />)
    const input = screen.getByLabelText('输入') as HTMLTextAreaElement

    fireEvent.change(input, { target: { value: '{"a":1}' } })
    expect(container.querySelector('[data-detected-format]')?.textContent).toContain('JSON')

    // 手动选源格式后不再重复显示嗅探结果
    fireEvent.click(within(groups().source).getByRole('radio', { name: 'YAML' }))
    expect(container.querySelector('[data-detected-format]')?.textContent ?? '').not.toContain('JSON')
  })

  it('converts to the target format chosen in the output header', () => {
    render(<FormatTool />)
    fireEvent.change(screen.getByLabelText('输入'), { target: { value: '{"a":1,"b":[2,3]}' } })
    fireEvent.click(within(groups().target).getByRole('radio', { name: 'YAML' }))
    fireEvent.click(screen.getByRole('button', { name: '转换' }))

    const output = screen.getByLabelText('结果') as HTMLTextAreaElement
    expect(output.value).toContain('a: 1')
    // 压缩只对 JSON 有意义
    expect(screen.getByRole('checkbox', { name: '压缩' })).toBeDisabled()
  })
})
