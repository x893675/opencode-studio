import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../../i18n'
import { writeToolDraft } from '../toolPageStore'
import { FormatTool } from './FormatTool'

vi.mock('../../../hooks/useSyntaxHighlight', () => ({
  MAX_HIGHLIGHT_CHARS: 160 * 1024,
  useSyntaxHighlightRef: () => ({ tokensRef: { current: null }, version: 0 }),
}))

const themeSnapshot = { codeWordWrap: true, codeFontScale: 0 }
vi.mock('../../../store/themeStore', () => ({
  themeStore: {
    subscribe: () => () => {},
    getSnapshot: () => themeSnapshot,
  },
}))

beforeAll(async () => {
  await i18n.changeLanguage('zh-CN')
})

interface SeedDraft {
  input?: string
  source?: string
  target?: string
  indent?: number
  sortKeys?: boolean
  minify?: boolean
}

function seed(overrides: SeedDraft = {}) {
  writeToolDraft('format:draft', {
    input: '',
    source: 'auto',
    target: 'json',
    indent: 2,
    sortKeys: false,
    minify: false,
    ...overrides,
  })
}

beforeEach(() => seed())

function groups() {
  return {
    source: screen.getByRole('radiogroup', { name: '源格式' }),
    target: screen.getByRole('radiogroup', { name: '目标格式' }),
  }
}

/** CodeMirror 把每行渲染成 .cm-line，textContent 直接拼会丢换行 */
function editorLines(label: string): string {
  const content = screen.getByLabelText(label)
  return Array.from(content.querySelectorAll('.cm-line'))
    .map(line => line.textContent ?? '')
    .join('\n')
}

describe('FormatTool', () => {
  it('keeps the format pickers in the panel headers with no native select', () => {
    const { container } = render(<FormatTool />)

    expect(container.querySelector('select')).toBeNull()
    const { source, target } = groups()
    expect(within(source).getAllByRole('radio')).toHaveLength(5)
    expect(within(target).getAllByRole('radio')).toHaveLength(4)
    expect(within(source).getByRole('radio', { name: '自动' })).toHaveAttribute('aria-checked', 'true')
    expect(within(target).getByRole('radio', { name: 'JSON' })).toHaveAttribute('aria-checked', 'true')
  })

  it('renders the editors through CodeMirror instead of textareas', () => {
    const { container } = render(<FormatTool />)

    expect(container.querySelector('textarea')).toBeNull()
    expect(container.querySelectorAll('.cm-editor')).toHaveLength(2)
    expect(container.querySelector('[data-tool-page]') ?? container.ownerDocument.body).toBeTruthy()
  })

  it('sniffs jsonc when the input carries comments', () => {
    seed({ input: '{\n  // note\n  "a": 1\n}' })
    const { container } = render(<FormatTool />)

    expect(container.querySelector('[data-detected-format]')?.textContent).toContain('JSONC')
  })

  it('shows the detected format only while the source picker is on auto', () => {
    seed({ input: '{"a":1}' })
    const { container } = render(<FormatTool />)

    expect(container.querySelector('[data-detected-format]')?.textContent).toContain('JSON')
    fireEvent.click(within(groups().source).getByRole('radio', { name: 'YAML' }))
    expect(container.querySelector('[data-detected-format]')?.textContent ?? '').not.toContain('JSON')
  })

  it('converts into the output editor using the target picked in its header', async () => {
    seed({ input: '{"a":1,"b":[2,3]}' })
    render(<FormatTool />)

    fireEvent.click(within(groups().target).getByRole('radio', { name: 'YAML' }))
    fireEvent.click(screen.getByRole('button', { name: '转换' }))

    await waitFor(() => expect(editorLines('结果')).toContain('a: 1'))
  })

  it('keeps comments when both sides are jsonc', async () => {
    seed({ input: '{\n  // keep me\n  "a": 1,\n}', target: 'jsonc' })
    render(<FormatTool />)

    fireEvent.click(screen.getByRole('button', { name: '转换' }))

    await waitFor(() => expect(editorLines('结果')).toBe('{\n  // keep me\n  "a": 1,\n}'))
  })

  it('locks key sorting while the target is jsonc', () => {
    seed({ sortKeys: true })
    render(<FormatTool />)

    const sortToggle = screen.getByRole('checkbox', { name: '按键名排序' })
    expect(sortToggle).toBeEnabled()

    fireEvent.click(within(groups().target).getByRole('radio', { name: 'JSONC' }))

    expect(screen.getByRole('checkbox', { name: '按键名排序' })).toBeDisabled()
    // 压缩对 JSONC 仍然有意义（去注释 + 单行）
    expect(screen.getByRole('checkbox', { name: '压缩' })).toBeEnabled()
  })

  it('escapes the input into a json string literal', async () => {
    seed({ input: 'a\nb' })
    render(<FormatTool />)

    fireEvent.click(screen.getByRole('button', { name: '转义' }))

    await waitFor(() => expect(editorLines('结果')).toBe('"a\\nb"'))
  })

  it('folds a block from the gutter', async () => {
    seed({ input: '{\n  "a": 1,\n  "b": {\n    "c": 2\n  }\n}' })
    const { container } = render(<FormatTool />)

    const inputEditor = container.querySelectorAll('.cm-editor')[0] as HTMLElement
    const linesBefore = editorLines('输入').split('\n').length
    const marker = inputEditor.querySelector('.cm-foldGutter .cm-gutterElement')
    expect(marker).not.toBeNull()

    fireEvent.click(marker as HTMLElement)

    await waitFor(() => expect(editorLines('输入').split('\n').length).toBeLessThan(linesBefore))
    expect(inputEditor.querySelector('.cm-foldPlaceholder')).not.toBeNull()
  })

  it('lists field paths and closes after jumping', async () => {
    seed({ input: '{\n  "service": "demo",\n  "limits": { "maxTabs": 24 }\n}' })
    render(<FormatTool />)

    fireEvent.click(document.querySelector('[data-field-trigger]') as HTMLElement)
    await waitFor(() => expect(document.querySelectorAll('[data-field-option]').length).toBe(3))

    const paths = Array.from(document.querySelectorAll('[data-field-option]')).map(node =>
      node.getAttribute('data-field-option'),
    )
    expect(paths).toEqual(['service', 'limits', 'limits.maxTabs'])

    fireEvent.click(document.querySelectorAll('[data-field-option]')[2] as HTMLElement)
    await waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeNull())
  })

  it('greys out the field menu when the source is not json', () => {
    seed({ input: 'a: 1\nb: 2' })
    render(<FormatTool />)

    expect(document.querySelector('[data-field-trigger]')).toBeDisabled()

    // 手动把源格式切成 JSON 之后就该可用（内容本身不是 JSON 也无所谓，列表会是空的）
    fireEvent.click(within(groups().source).getByRole('radio', { name: 'JSON' }))
    expect(document.querySelector('[data-field-trigger]')).toBeEnabled()
  })

  it('unescapes an escaped document back to plain text', async () => {
    seed({ input: '{\\"a\\":1}' })
    render(<FormatTool />)

    fireEvent.click(screen.getByRole('button', { name: '还原' }))

    await waitFor(() => expect(editorLines('结果')).toBe('{"a":1}'))
  })
})
