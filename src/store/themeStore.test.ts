import { beforeEach, describe, expect, it } from 'vitest'
import { themeStore } from './themeStore'

describe('themeStore · 流式输出设置', () => {
  it('默认开启逐字节奏与尾部淡入', () => {
    expect(themeStore.streamPacingEnabled).toBe(true)
    expect(themeStore.streamFadeEnabled).toBe(true)
  })

  it('开关会持久化，便于还原为无淡入的原版观感', () => {
    themeStore.setStreamFadeEnabled(false)
    expect(themeStore.streamFadeEnabled).toBe(false)
    expect(localStorage.getItem('stream-fade-enabled')).toBe('false')

    themeStore.setStreamPacingEnabled(false)
    expect(themeStore.streamPacingEnabled).toBe(false)
    expect(localStorage.getItem('stream-pacing-enabled')).toBe('false')

    themeStore.setStreamPacingEnabled(true)
    themeStore.setStreamFadeEnabled(true)
    expect(localStorage.getItem('stream-pacing-enabled')).toBe('true')
    expect(localStorage.getItem('stream-fade-enabled')).toBe('true')
  })
})

describe('themeStore · 长代码块折叠', () => {
  it('默认开启', () => {
    expect(themeStore.markdownCodeFoldEnabled).toBe(true)
  })

  it('开关会持久化', () => {
    themeStore.setMarkdownCodeFoldEnabled(false)
    expect(themeStore.markdownCodeFoldEnabled).toBe(false)
    expect(localStorage.getItem('markdown-code-fold-enabled')).toBe('false')

    themeStore.setMarkdownCodeFoldEnabled(true)
    expect(themeStore.markdownCodeFoldEnabled).toBe(true)
    expect(localStorage.getItem('markdown-code-fold-enabled')).toBe('true')
  })
})

describe('themeStore · 对话列/输入框自定义宽度（chatContentWidth / chatInputWidth）', () => {
  beforeEach(() => {
    localStorage.clear()
    themeStore.setChatContentWidth(null)
    themeStore.setChatInputWidth(null)
  })

  it('setChatContentWidth 持久化 px，null 清除', () => {
    themeStore.setChatContentWidth(900)
    expect(themeStore.chatContentWidth).toBe(900)
    expect(localStorage.getItem('chat-content-width')).toBe('900')

    themeStore.setChatContentWidth(null)
    expect(themeStore.chatContentWidth).toBeNull()
    expect(localStorage.getItem('chat-content-width')).toBeNull()
  })

  it('setChatInputWidth 持久化 px，null 清除', () => {
    themeStore.setChatInputWidth(820)
    expect(themeStore.chatInputWidth).toBe(820)
    expect(localStorage.getItem('chat-input-width')).toBe('820')

    themeStore.setChatInputWidth(null)
    expect(themeStore.chatInputWidth).toBeNull()
    expect(localStorage.getItem('chat-input-width')).toBeNull()
  })

  it('非法值（0/负数/NaN）一律归一为 null', () => {
    themeStore.setChatContentWidth(0)
    expect(themeStore.chatContentWidth).toBeNull()
    themeStore.setChatInputWidth(-100)
    expect(themeStore.chatInputWidth).toBeNull()
    themeStore.setChatContentWidth(Number.NaN)
    expect(themeStore.chatContentWidth).toBeNull()
  })

  it('两个宽度互不影响（独立调整）', () => {
    themeStore.setChatContentWidth(900)
    themeStore.setChatInputWidth(820)
    expect(themeStore.chatContentWidth).toBe(900)
    expect(themeStore.chatInputWidth).toBe(820)

    themeStore.setChatContentWidth(null)
    expect(themeStore.chatContentWidth).toBeNull()
    expect(themeStore.chatInputWidth).toBe(820)
  })

  it('切换宽屏模式（开或关）会把两个自定义宽度一起重置', () => {
    const originalWide = themeStore.wideMode

    themeStore.setChatContentWidth(900)
    themeStore.setChatInputWidth(820)
    themeStore.setWideMode(!originalWide) // 切到另一档
    expect(themeStore.chatContentWidth).toBeNull()
    expect(themeStore.chatInputWidth).toBeNull()
    expect(localStorage.getItem('chat-content-width')).toBeNull()
    expect(localStorage.getItem('chat-input-width')).toBeNull()

    themeStore.setChatContentWidth(1000)
    themeStore.setChatInputWidth(860)
    themeStore.setWideMode(originalWide) // 再切回来
    expect(themeStore.chatContentWidth).toBeNull()
    expect(themeStore.chatInputWidth).toBeNull()

    // 同值 setWideMode 是 no-op，不应误清
    themeStore.setChatContentWidth(1000)
    themeStore.setWideMode(originalWide)
    expect(themeStore.chatContentWidth).toBe(1000)
    themeStore.setChatContentWidth(null)
  })
})

describe('themeStore · 字体', () => {
  it('UI / 代码字体可分别设置并持久化，空串回落默认并移除存储', () => {
    themeStore.setUIFontFamily("'Inter', sans-serif")
    themeStore.setCodeFontFamily("'JetBrains Mono', monospace")

    expect(themeStore.uiFontFamily).toBe("'Inter', sans-serif")
    expect(themeStore.codeFontFamily).toBe("'JetBrains Mono', monospace")
    expect(localStorage.getItem('ui-font-family')).toBe("'Inter', sans-serif")
    expect(localStorage.getItem('code-font-family')).toBe("'JetBrains Mono', monospace")

    const style = document.getElementById('opencode-font-family')
    expect(style?.textContent).toContain('--font-ui-sans:')
    expect(style?.textContent).toContain('--font-mono:')

    // 只清掉 UI 字体时，代码字体仍然生效
    themeStore.setUIFontFamily('  ')
    expect(themeStore.uiFontFamily).toBe('')
    expect(localStorage.getItem('ui-font-family')).toBeNull()
    expect(document.getElementById('opencode-font-family')?.textContent).not.toContain('--font-ui-sans:')

    themeStore.setCodeFontFamily('')
    expect(themeStore.codeFontFamily).toBe('')
    expect(localStorage.getItem('code-font-family')).toBeNull()
    expect(document.getElementById('opencode-font-family')).toBeNull()
  })

  it('字体样式排在自定义 CSS 之前，用户自定义字体仍能覆盖', () => {
    themeStore.setCustomCSS(':root:root { --font-ui-sans: "User Font"; }')
    themeStore.setUIFontFamily("'Inter', sans-serif")

    const fontStyle = document.getElementById('opencode-font-family')
    const customStyle = document.getElementById('opencode-custom-css')
    expect(fontStyle).toBeTruthy()
    expect(customStyle).toBeTruthy()
    expect(fontStyle!.compareDocumentPosition(customStyle!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    themeStore.setCustomCSS('')
    themeStore.setUIFontFamily('')
  })
})

describe('themeStore · 主题附加 CSS', () => {
  it('切换主题时把预设自带的 CSS 一并注入，切走后不残留', () => {
    themeStore.setPreset('cyber-neon')
    const style = document.getElementById('opencode-theme-vars')
    expect(style?.textContent).toContain('--bg-100')
    expect(style?.textContent).toContain('::selection')

    themeStore.setPreset('eucalyptus')
    expect(style?.textContent).toContain('--bg-100')
    expect(style?.textContent).not.toContain('::selection')
  })
})
