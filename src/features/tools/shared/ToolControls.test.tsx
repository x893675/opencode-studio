import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { NumberField } from './ToolControls'

function Harness({ initial = 16, min = 4, max = 128 }: { initial?: number; min?: number; max?: number }) {
  const [value, setValue] = useState(initial)
  return (
    <div>
      <NumberField value={value} min={min} max={max} label="长度" onCommit={setValue} />
      <output data-testid="committed">{value}</output>
    </div>
  )
}

function field(): HTMLInputElement {
  return screen.getByLabelText('长度') as HTMLInputElement
}

function committed(): string | null {
  return screen.getByTestId('committed').textContent
}

describe('NumberField', () => {
  it('renders a text input so the browser shows no spinners', () => {
    render(<Harness />)

    expect(field().type).toBe('text')
    expect(field()).toHaveAttribute('inputmode', 'numeric')
  })

  it('allows clearing the field instead of falling back to 0', () => {
    render(<Harness />)

    fireEvent.change(field(), { target: { value: '' } })

    expect(field().value).toBe('')
    expect(committed()).toBe('16')
  })

  it('ignores non-digit characters', () => {
    render(<Harness />)

    fireEvent.change(field(), { target: { value: '1a6-.' } })

    expect(field().value).toBe('16')
  })

  it('drops leading zeros while typing', () => {
    render(<Harness />)

    fireEvent.change(field(), { target: { value: '' } })
    fireEvent.change(field(), { target: { value: '05' } })

    expect(field().value).toBe('5')
  })

  it('commits values inside the range while typing', () => {
    render(<Harness />)

    fireEvent.change(field(), { target: { value: '2' } })
    // 低于下限只是中间态，不能顺手钳成 4
    expect(committed()).toBe('16')

    fireEvent.change(field(), { target: { value: '24' } })
    expect(committed()).toBe('24')
  })

  it('clamps to the range on blur and rewrites the field', () => {
    render(<Harness />)

    fireEvent.change(field(), { target: { value: '2' } })
    fireEvent.blur(field())
    expect(committed()).toBe('4')
    expect(field().value).toBe('4')

    fireEvent.change(field(), { target: { value: '999' } })
    fireEvent.blur(field())
    expect(committed()).toBe('128')
    expect(field().value).toBe('128')
  })

  it('restores the last valid value when blurred empty', () => {
    render(<Harness />)

    fireEvent.change(field(), { target: { value: '' } })
    fireEvent.blur(field())

    expect(field().value).toBe('16')
    expect(committed()).toBe('16')
  })

  it('steps with ArrowUp / ArrowDown since native spinners are gone', () => {
    render(<Harness />)

    fireEvent.focus(field())
    fireEvent.keyDown(field(), { key: 'ArrowUp' })
    expect(committed()).toBe('17')
    expect(field().value).toBe('17')

    fireEvent.keyDown(field(), { key: 'ArrowDown' })
    fireEvent.keyDown(field(), { key: 'ArrowDown' })
    expect(committed()).toBe('15')
  })

  it('follows external value changes while not focused', () => {
    function External() {
      const [value, setValue] = useState(8)
      return (
        <>
          <NumberField value={value} min={4} max={128} label="长度" onCommit={setValue} />
          <button type="button" onClick={() => setValue(32)}>
            slider
          </button>
        </>
      )
    }

    render(<External />)
    fireEvent.click(screen.getByRole('button', { name: 'slider' }))

    expect(field().value).toBe('32')
  })
})
