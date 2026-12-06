import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import i18n from '../../../i18n'
import { browserTimeZone } from './lib/timezone'
import { TimestampTool } from './TimestampTool'

beforeAll(async () => {
  await i18n.changeLanguage('zh-CN')
})

describe('TimestampTool', () => {
  it('picks the time zone with the searchable picker instead of a native select', () => {
    const { container } = render(<TimestampTool />)

    expect(container.querySelector('select')).toBeNull()
    expect(screen.getByRole('button', { name: '时区' })).toHaveTextContent(browserTimeZone())
  })
})
