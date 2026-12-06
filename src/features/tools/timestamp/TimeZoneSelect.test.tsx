import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import { TimeZoneSelect } from './TimeZoneSelect'

beforeAll(async () => {
  await i18n.changeLanguage('zh-CN')
})

const ZONES = ['UTC', 'Africa/Cairo', 'America/New_York', 'Asia/Shanghai', 'Asia/Tokyo', 'Europe/Berlin']

function setup(value = 'Asia/Shanghai') {
  const onChange = vi.fn()
  render(<TimeZoneSelect value={value} zones={ZONES} onChange={onChange} label="时区" />)
  return { onChange }
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: '时区' }))
  return screen.getByRole('combobox') as HTMLInputElement
}

describe('TimeZoneSelect', () => {
  it('shows the current zone on a plain button instead of a native select', () => {
    const { container } = render(
      <TimeZoneSelect value="Asia/Shanghai" zones={ZONES} onChange={() => {}} label="时区" />,
    )

    expect(container.querySelector('select')).toBeNull()
    const trigger = screen.getByRole('button', { name: '时区' })
    expect(trigger).toHaveTextContent('Asia/Shanghai')
    expect(trigger).toHaveTextContent('UTC+08:00')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('lists every zone on open, current first, with its offset', () => {
    setup()
    openMenu()

    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(ZONES.length)
    expect(options[0]).toHaveTextContent('Asia/Shanghai')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(options[1]).toHaveTextContent('UTC')
  })

  it('filters by query, matching underscores as spaces and ignoring case', () => {
    setup()
    const search = openMenu()

    fireEvent.change(search, { target: { value: 'NEW york' } })
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('America/New_York')

    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByText('没有匹配的时区')).toBeInTheDocument()
  })

  it('selects by click and closes', () => {
    const { onChange } = setup()
    openMenu()

    fireEvent.click(screen.getByRole('option', { name: /Europe\/Berlin/ }))

    expect(onChange).toHaveBeenCalledWith('Europe/Berlin')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('moves the highlight with arrow keys and selects with Enter', () => {
    const { onChange } = setup()
    const search = openMenu()

    // 打开时高亮当前值（第一项）
    expect(search).toHaveAttribute('aria-activedescendant', expect.stringContaining('opt-0'))

    fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(search).toHaveAttribute('aria-activedescendant', expect.stringContaining('opt-1'))

    fireEvent.keyDown(search, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('UTC')
  })

  it('closes on Escape and returns focus to the trigger', () => {
    setup()
    const search = openMenu()

    fireEvent.keyDown(search, { key: 'Escape' })

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole('button', { name: '时区' })).toHaveFocus()
  })

  it('caps the rendered rows and says how many are left', () => {
    const many = Array.from({ length: 120 }, (_, index) => `Zone/${String(index).padStart(3, '0')}`)
    render(<TimeZoneSelect value="Zone/000" zones={many} onChange={() => {}} label="时区" />)
    openMenu()

    expect(screen.getAllByRole('option')).toHaveLength(80)
    expect(screen.getByText(/只显示前 80 个/)).toBeInTheDocument()
  })
})
