import { describe, expect, it } from 'vitest'
import { builtinThemes, getThemePreset, DEFAULT_THEME_ID } from './index'
import type { ThemeColors } from './index'

const COLOR_GROUPS: Record<string, readonly string[]> = {
  background: ['bg000', 'bg100', 'bg200', 'bg300', 'bg400'],
  text: ['text000', 'text100', 'text200', 'text300', 'text400', 'text500', 'text600'],
  accent: ['brand', 'main000', 'main100', 'main200', 'secondary100'],
  semantic: [
    'success100',
    'success200',
    'successBg',
    'warning100',
    'warning200',
    'warningBg',
    'danger000',
    'danger100',
    'danger200',
    'dangerBg',
    'danger900',
    'info100',
    'info200',
    'infoBg',
  ],
  border: ['border100', 'border200', 'border300'],
}

/** 主题引擎会把 token 拼成 `hsl(var(--x))`，必须是「H S% L%」而不是完整颜色函数 */
const HSL_TOKEN = /^\d+(\.\d+)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%$/

function expectCompletePalette(colors: ThemeColors, id: string) {
  for (const [group, keys] of Object.entries(COLOR_GROUPS)) {
    const bucket = colors[group as keyof ThemeColors] as Record<string, string | undefined>
    for (const key of keys) {
      const value = bucket[key]
      expect(value, `${id}.${group}.${key} 缺失`).toBeTruthy()
      expect(value, `${id}.${group}.${key} 不是 HSL token`).toMatch(HSL_TOKEN)
    }
  }
}

describe('内置主题预设', () => {
  it('每个预设都有唯一 id，且能通过 getThemePreset 取回', () => {
    const ids = builtinThemes.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)

    for (const preset of builtinThemes) {
      expect(getThemePreset(preset.id)).toBe(preset)
      expect(preset.name.trim()).not.toBe('')
      expect(preset.description.trim()).not.toBe('')
    }
  })

  it('默认主题保持不变', () => {
    expect(getThemePreset(DEFAULT_THEME_ID)?.id).toBe('eucalyptus')
  })

  it('所有预设的亮/暗两套色板都完整且为 HSL token', () => {
    for (const preset of builtinThemes) {
      expectCompletePalette(preset.light, `${preset.id}.light`)
      expectCompletePalette(preset.dark, `${preset.id}.dark`)
    }
  })

  it('新增加的极客主题可用，且霓虹系带表现层 CSS', () => {
    for (const id of ['cyber-neon', 'phosphor', 'synthwave', 'tokyo-night', 'hazard', 'vaporwave', 'ember']) {
      expect(getThemePreset(id), `${id} 未注册`).toBeTruthy()
    }

    for (const id of ['cyber-neon', 'phosphor', 'synthwave', 'hazard', 'vaporwave', 'ember']) {
      const preset = getThemePreset(id)!
      // 附加 CSS 只能消费主题变量，不能写死颜色
      expect(preset.css).toContain('var(--accent-main-100)')
      expect(preset.css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i)
    }
    expect(getThemePreset('tokyo-night')!.css).toBeUndefined()
  })
})
