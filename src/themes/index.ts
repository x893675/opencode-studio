/**
 * 主题系统
 *
 * 架构说明：
 * - 每个"主题风格"（ThemePreset）包含 light 和 dark 两套配色
 * - 用户选择 主题风格 + 日夜模式（system/light/dark）
 * - 自定义主题通过用户提供的 CSS 覆盖 CSS 变量实现
 *
 * 颜色格式：HSL 不带 hsl() 包装，如 '210 90% 50%'
 */

// ============================================
// Types
// ============================================

export interface ThemeColors {
  /** 背景色 */
  background: {
    bg000: string
    bg100: string
    bg200: string
    bg300: string
    bg400: string
  }
  /** 文本色 */
  text: {
    text000: string
    text100: string
    text200: string
    text300: string
    text400: string
    text500: string
    text600: string
  }
  /** 品牌色 */
  accent: {
    brand: string
    main000: string
    main100: string
    main200: string
    secondary100: string
  }
  /** 语义化颜色 */
  semantic: {
    success100: string
    success200: string
    successBg: string
    warning100: string
    warning200: string
    warningBg: string
    danger000: string
    danger100: string
    danger200: string
    dangerBg: string
    danger900: string
    info100: string
    info200: string
    infoBg: string
  }
  /** 边框色 */
  border: {
    border100: string
    border200: string
    border300: string
  }
  /** 特殊色 */
  special?: {
    alwaysBlack?: string
    alwaysWhite?: string
    oncolor100?: string
  }
}

export interface ThemePreset {
  id: string
  name: string
  description: string
  light: ThemeColors
  dark: ThemeColors
  /**
   * 可选附加 CSS（跟随主题注入，位于颜色变量之后）。
   * 用于表现层增强（选区染色、霓虹光晕等），导入的官方主题通常不带。
   */
  css?: string
}

// ============================================
// Eucalyptus 主题 - 莫兰迪色系，默认主题
// ============================================
// 设计理念：
// - 灵感来自北欧森林与晨雾，莫兰迪色系高级灰调
// - 日间：极淡灰调底色搭配低饱和桉树绿，清爽冷静
// - 夜间：深邃的岩石蓝灰（非纯黑），对比度柔和护眼
// - 品牌色为桉树绿 (hsl 165)，辅助色板岩蓝 (hsl 200)

const eucalyptusLight: ThemeColors = {
  background: {
    bg000: '150 10% 99%',
    bg100: '150 12% 96%',
    bg200: '150 12% 93%',
    bg300: '150 10% 89%',
    bg400: '150 10% 85%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '170 15% 15%',
    text200: '170 10% 40%',
    text300: '170 8% 55%',
    text400: '170 8% 70%',
    text500: '170 6% 78%',
    text600: '170 10% 85%',
  },
  accent: {
    brand: '165 45% 42%',
    main000: '165 40% 35%',
    main100: '165 45% 42%',
    main200: '165 50% 48%',
    secondary100: '200 45% 50%',
  },
  semantic: {
    success100: '140 40% 40%',
    success200: '140 35% 32%',
    successBg: '140 30% 94%',
    warning100: '35 80% 45%',
    warning200: '35 70% 38%',
    warningBg: '35 60% 94%',
    danger000: '5 55% 40%',
    danger100: '5 60% 55%',
    danger200: '5 65% 62%',
    dangerBg: '5 60% 96%',
    danger900: '5 50% 93%',
    info100: '200 50% 50%',
    info200: '200 45% 60%',
    infoBg: '200 40% 95%',
  },
  border: {
    border100: '160 10% 86%',
    border200: '160 10% 82%',
    border300: '160 10% 75%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const eucalyptusDark: ThemeColors = {
  background: {
    bg000: '210 20% 18%',
    bg100: '210 20% 14%',
    bg200: '210 20% 11%',
    bg300: '210 20% 9%',
    bg400: '210 25% 6%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '210 15% 92%',
    text200: '210 10% 70%',
    text300: '210 8% 55%',
    text400: '210 8% 40%',
    text500: '210 6% 32%',
    text600: '210 10% 25%',
  },
  accent: {
    brand: '165 50% 55%',
    main000: '165 45% 45%',
    main100: '165 50% 55%',
    main200: '165 55% 65%',
    secondary100: '200 50% 60%',
  },
  semantic: {
    success100: '140 50% 55%',
    success200: '140 45% 62%',
    successBg: '140 30% 15%',
    warning100: '35 80% 60%',
    warning200: '35 75% 68%',
    warningBg: '35 30% 15%',
    danger000: '5 65% 60%',
    danger100: '5 70% 65%',
    danger200: '5 72% 72%',
    dangerBg: '5 30% 15%',
    danger900: '5 28% 22%',
    info100: '200 60% 65%',
    info200: '200 55% 72%',
    infoBg: '200 30% 15%',
  },
  border: {
    border100: '210 15% 22%',
    border200: '210 15% 26%',
    border300: '210 15% 32%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const eucalyptusTheme: ThemePreset = {
  id: 'eucalyptus',
  name: 'Eucalyptus',
  description: 'Morandi tones, fresh and eye-friendly',
  light: eucalyptusLight,
  dark: eucalyptusDark,
}

// 默认主题 ID
export const DEFAULT_THEME_ID = 'eucalyptus'

// ============================================
// Claude 主题 - 暖调橙色品牌风格
// ============================================

const claudeLight: ThemeColors = {
  background: {
    bg000: '45 40% 99%',
    bg100: '45 35% 96%',
    bg200: '45 30% 93%',
    bg300: '45 25% 90%',
    bg400: '45 20% 86%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '30 10% 15%',
    text200: '30 8% 35%',
    text300: '30 6% 50%',
    text400: '30 5% 60%',
    text500: '30 4% 70%',
    text600: '30 3% 82%',
  },
  accent: {
    brand: '24 90% 50%',
    main000: '24 85% 45%',
    main100: '24 90% 50%',
    main200: '24 95% 55%',
    secondary100: '210 85% 50%',
  },
  semantic: {
    success100: '142 70% 40%',
    success200: '142 65% 32%',
    successBg: '142 60% 94%',
    warning100: '38 92% 48%',
    warning200: '32 88% 42%',
    warningBg: '48 90% 92%',
    danger000: '0 65% 38%',
    danger100: '0 72% 48%',
    danger200: '0 78% 58%',
    dangerBg: '0 75% 95%',
    danger900: '0 55% 92%',
    info100: '210 85% 48%',
    info200: '210 80% 58%',
    infoBg: '210 90% 95%',
  },
  border: {
    border100: '35 15% 82%',
    border200: '35 12% 85%',
    border300: '35 18% 78%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const claudeDark: ThemeColors = {
  background: {
    bg000: '30 3% 20%',
    bg100: '30 3% 15%',
    bg200: '30 3% 12%',
    bg300: '30 3% 9%',
    bg400: '0 0% 5%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '40 20% 95%',
    text200: '40 10% 75%',
    text300: '40 5% 60%',
    text400: '40 3% 50%',
    text500: '40 2% 40%',
    text600: '40 2% 30%',
  },
  accent: {
    brand: '24 70% 55%',
    main000: '24 75% 50%',
    main100: '24 80% 58%',
    main200: '24 85% 62%',
    secondary100: '210 80% 60%',
  },
  semantic: {
    success100: '142 70% 50%',
    success200: '142 65% 60%',
    successBg: '142 50% 15%',
    warning100: '38 90% 55%',
    warning200: '38 85% 65%',
    warningBg: '38 50% 15%',
    danger000: '0 85% 65%',
    danger100: '0 70% 55%',
    danger200: '0 75% 65%',
    dangerBg: '0 50% 15%',
    danger900: '0 50% 25%',
    info100: '210 85% 60%',
    info200: '210 80% 70%',
    infoBg: '210 50% 15%',
  },
  border: {
    border100: '40 5% 25%',
    border200: '40 5% 30%',
    border300: '40 5% 35%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const claudeTheme: ThemePreset = {
  id: 'claude',
  name: 'Claude',
  description: 'Warm orange tones, the classic look',
  light: claudeLight,
  dark: claudeDark,
}

// ============================================
// Breeze 主题 - 现代化清新护眼
// ============================================
// 设计理念：
// - 冷色调蓝绿为品牌色，视觉清爽
// - 日间模式：浅灰蓝底色，低饱和度，减少视觉疲劳
// - 夜间模式：深蓝灰底色，不纯黑，对比度舒适
// - 所有背景饱和度极低（2-8%），阅读不累

const breezeLight: ThemeColors = {
  background: {
    bg000: '210 20% 99%', // 极淡蓝白
    bg100: '210 15% 96.5%', // 浅灰蓝
    bg200: '210 12% 93.5%', // 淡灰蓝
    bg300: '210 10% 90%', // 中灰蓝
    bg400: '210 8% 86%', // 深灰蓝
  },
  text: {
    text000: '0 0% 100%', // 纯白（on-dark surface）
    text100: '215 15% 14%', // 主文本 - 深蓝灰
    text200: '215 10% 34%', // 次要文本
    text300: '215 7% 48%', // 辅助文本
    text400: '215 5% 58%', // 占位符
    text500: '215 4% 68%', // 禁用
    text600: '215 3% 80%', // 分隔线
  },
  accent: {
    brand: '187 72% 42%', // 青绿色品牌色 - 清新感
    main000: '187 68% 36%', // 深青绿
    main100: '187 72% 42%', // 主青绿
    main200: '187 75% 48%', // 浅青绿
    secondary100: '230 65% 55%', // 靛蓝辅助色
  },
  semantic: {
    success100: '152 60% 38%',
    success200: '152 55% 30%',
    successBg: '152 50% 94%',
    warning100: '42 85% 46%',
    warning200: '36 80% 40%',
    warningBg: '48 80% 93%',
    danger000: '4 60% 36%',
    danger100: '4 65% 46%',
    danger200: '4 70% 56%',
    dangerBg: '4 65% 95%',
    danger900: '4 50% 92%',
    info100: '215 75% 48%',
    info200: '215 70% 58%',
    infoBg: '215 80% 95%',
  },
  border: {
    border100: '210 10% 83%',
    border200: '210 8% 86%',
    border300: '210 12% 78%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const breezeDark: ThemeColors = {
  background: {
    bg000: '215 8% 20%', // 深蓝灰（最亮表面）
    bg100: '215 8% 14%', // 主背景
    bg200: '215 8% 11%', // 下沉面板
    bg300: '215 8% 8%', // 更深
    bg400: '215 10% 5%', // 最深
  },
  text: {
    text000: '0 0% 100%',
    text100: '210 15% 93%', // 主文本 - 淡蓝白
    text200: '210 8% 72%', // 次要文本
    text300: '210 5% 58%', // 辅助文本
    text400: '210 3% 48%', // 占位符
    text500: '210 2% 38%', // 禁用
    text600: '210 2% 28%', // 分隔线
  },
  accent: {
    brand: '187 65% 52%',
    main000: '187 60% 46%',
    main100: '187 65% 52%',
    main200: '187 68% 58%',
    secondary100: '230 60% 62%',
  },
  semantic: {
    success100: '152 55% 48%',
    success200: '152 50% 58%',
    successBg: '152 40% 14%',
    warning100: '42 82% 52%',
    warning200: '42 78% 62%',
    warningBg: '42 45% 14%',
    danger000: '4 75% 62%',
    danger100: '4 65% 52%',
    danger200: '4 68% 62%',
    dangerBg: '4 45% 14%',
    danger900: '4 42% 24%',
    info100: '215 75% 58%',
    info200: '215 70% 68%',
    infoBg: '215 45% 14%',
  },
  border: {
    border100: '215 6% 24%',
    border200: '215 5% 28%',
    border300: '215 7% 32%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const breezeTheme: ThemePreset = {
  id: 'breeze',
  name: 'Breeze',
  description: 'Cool teal tones, easy on the eyes',
  light: breezeLight,
  dark: breezeDark,
}

// ============================================
// Sakura 主题 - 粉白色系
// ============================================

const sakuraLight: ThemeColors = {
  background: {
    bg000: '350 30% 99%',
    bg100: '350 25% 97%',
    bg200: '350 20% 94%',
    bg300: '350 18% 90%',
    bg400: '350 15% 86%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '340 20% 15%',
    text200: '340 15% 35%',
    text300: '340 10% 50%',
    text400: '340 8% 62%',
    text500: '340 6% 72%',
    text600: '340 5% 82%',
  },
  accent: {
    brand: '340 70% 55%',
    main000: '340 65% 48%',
    main100: '340 70% 55%',
    main200: '340 75% 62%',
    secondary100: '320 60% 50%',
  },
  semantic: {
    success100: '140 50% 42%',
    success200: '140 45% 35%',
    successBg: '140 40% 94%',
    warning100: '35 85% 48%',
    warning200: '35 80% 40%',
    warningBg: '35 70% 93%',
    danger000: '350 65% 45%',
    danger100: '350 70% 55%',
    danger200: '350 75% 62%',
    dangerBg: '350 60% 95%',
    danger900: '350 50% 92%',
    info100: '200 70% 50%',
    info200: '200 65% 58%',
    infoBg: '200 60% 95%',
  },
  border: {
    border100: '350 15% 88%',
    border200: '350 12% 84%',
    border300: '350 10% 78%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const sakuraDark: ThemeColors = {
  background: {
    bg000: '340 15% 18%',
    bg100: '340 15% 14%',
    bg200: '340 12% 11%',
    bg300: '340 10% 9%',
    bg400: '340 8% 6%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '350 15% 92%',
    text200: '350 10% 72%',
    text300: '350 8% 58%',
    text400: '350 6% 48%',
    text500: '350 5% 38%',
    text600: '350 4% 28%',
  },
  accent: {
    brand: '340 65% 60%',
    main000: '340 60% 52%',
    main100: '340 65% 60%',
    main200: '340 70% 68%',
    secondary100: '320 55% 62%',
  },
  semantic: {
    success100: '140 55% 52%',
    success200: '140 50% 60%',
    successBg: '140 35% 14%',
    warning100: '35 85% 58%',
    warning200: '35 80% 65%',
    warningBg: '35 30% 14%',
    danger000: '350 75% 62%',
    danger100: '350 70% 58%',
    danger200: '350 72% 68%',
    dangerBg: '350 30% 14%',
    danger900: '350 25% 22%',
    info100: '200 75% 62%',
    info200: '200 70% 70%',
    infoBg: '200 30% 14%',
  },
  border: {
    border100: '340 10% 24%',
    border200: '340 8% 28%',
    border300: '340 6% 34%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const sakuraTheme: ThemePreset = {
  id: 'sakura',
  name: 'Sakura',
  description: 'Soft pink tones, gentle and warm',
  light: sakuraLight,
  dark: sakuraDark,
}

// ============================================
// Ocean 主题 - 蓝白色系
// ============================================

const oceanLight: ThemeColors = {
  background: {
    bg000: '215 40% 99%',
    bg100: '215 35% 97%',
    bg200: '215 30% 94%',
    bg300: '215 25% 90%',
    bg400: '215 20% 86%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '220 25% 15%',
    text200: '220 20% 35%',
    text300: '220 15% 50%',
    text400: '220 12% 62%',
    text500: '220 10% 72%',
    text600: '220 8% 82%',
  },
  accent: {
    brand: '215 80% 52%',
    main000: '215 75% 45%',
    main100: '215 80% 52%',
    main200: '215 85% 58%',
    secondary100: '200 70% 50%',
  },
  semantic: {
    success100: '155 60% 40%',
    success200: '155 55% 32%',
    successBg: '155 50% 94%',
    warning100: '40 90% 48%',
    warning200: '35 85% 40%',
    warningBg: '40 80% 93%',
    danger000: '0 70% 45%',
    danger100: '0 75% 55%',
    danger200: '0 80% 62%',
    dangerBg: '0 70% 95%',
    danger900: '0 55% 92%',
    info100: '215 80% 50%',
    info200: '215 75% 58%',
    infoBg: '215 70% 95%',
  },
  border: {
    border100: '215 20% 86%',
    border200: '215 18% 82%',
    border300: '215 15% 76%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const oceanDark: ThemeColors = {
  background: {
    bg000: '220 30% 16%',
    bg100: '220 30% 12%',
    bg200: '220 28% 10%',
    bg300: '220 25% 8%',
    bg400: '220 20% 5%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '215 20% 92%',
    text200: '215 15% 72%',
    text300: '215 12% 58%',
    text400: '215 10% 48%',
    text500: '215 8% 38%',
    text600: '215 6% 28%',
  },
  accent: {
    brand: '215 75% 58%',
    main000: '215 70% 50%',
    main100: '215 75% 58%',
    main200: '215 80% 65%',
    secondary100: '200 65% 60%',
  },
  semantic: {
    success100: '155 65% 55%',
    success200: '155 60% 62%',
    successBg: '155 35% 14%',
    warning100: '40 90% 60%',
    warning200: '40 85% 68%',
    warningBg: '40 30% 14%',
    danger000: '0 80% 62%',
    danger100: '0 75% 58%',
    danger200: '0 78% 68%',
    dangerBg: '0 30% 14%',
    danger900: '0 25% 22%',
    info100: '215 80% 62%',
    info200: '215 75% 70%',
    infoBg: '215 30% 14%',
  },
  border: {
    border100: '220 15% 22%',
    border200: '220 12% 26%',
    border300: '220 10% 32%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const oceanTheme: ThemePreset = {
  id: 'ocean',
  name: 'Ocean',
  description: 'Deep blue tones, calm and focused',
  light: oceanLight,
  dark: oceanDark,
}

const draculaLight: ThemeColors = {
  background: {
    bg000: '48 100% 96%',
    bg100: '48 88% 94%',
    bg200: '45 52% 90%',
    bg300: '240 19% 88%',
    bg400: '240 19% 84%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '0 0% 12%',
    text200: '49 18% 36%',
    text300: '46 14% 46%',
    text400: '45 12% 58%',
    text500: '240 19% 84%',
    text600: '240 19% 88%',
  },
  accent: {
    brand: '252 54% 54%',
    main000: '336 78% 36%',
    main100: '252 54% 54%',
    main200: '265 89% 78%',
    secondary100: '198 96% 30%',
  },
  semantic: {
    success100: '114 84% 24%',
    success200: '120 90% 30%',
    successBg: '48 100% 96%',
    warning100: '24 78% 36%',
    warning200: '54 78% 36%',
    warningBg: '48 100% 96%',
    danger000: '6 66% 48%',
    danger100: '12 72% 54%',
    danger200: '0 100% 67%',
    dangerBg: '48 100% 96%',
    danger900: '240 19% 84%',
    info100: '198 96% 30%',
    info200: '204 100% 42%',
    infoBg: '48 100% 96%',
  },
  border: {
    border100: '240 19% 88%',
    border200: '240 19% 84%',
    border300: '49 18% 36%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const draculaDark: ThemeColors = {
  background: {
    bg000: '231 15% 18%',
    bg100: '233 16% 16%',
    bg200: '233 17% 14%',
    bg300: '233 18% 12%',
    bg400: '233 20% 10%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '60 30% 96%',
    text200: '60 23% 90%',
    text300: '225 27% 51%',
    text400: '228 16% 62%',
    text500: '232 14% 31%',
    text600: '233 17% 14%',
  },
  accent: {
    brand: '265 89% 78%',
    main000: '258 60% 60%',
    main100: '265 89% 78%',
    main200: '265 89% 78%',
    secondary100: '225 27% 51%',
  },
  semantic: {
    success100: '135 94% 65%',
    success200: '120 90% 30%',
    successBg: '235 14% 15%',
    warning100: '31 100% 71%',
    warning200: '54 78% 36%',
    warningBg: '235 14% 15%',
    danger000: '0 100% 67%',
    danger100: '12 72% 54%',
    danger200: '0 100% 67%',
    dangerBg: '235 14% 15%',
    danger900: '230 15% 24%',
    info100: '191 97% 77%',
    info200: '204 100% 42%',
    infoBg: '235 14% 15%',
  },
  border: {
    border100: '232 14% 31%',
    border200: '232 14% 31%',
    border300: '225 27% 51%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const draculaTheme: ThemePreset = {
  id: 'dracula',
  name: 'Dracula',
  description: 'Official Dracula preset with Alucard day and monochrome night',
  light: draculaLight,
  dark: draculaDark,
}

// ============================================
// Obsidian 主题 - 纯黑高对比
// ============================================

const obsidianLight: ThemeColors = {
  background: {
    bg000: '0 0% 100%',
    bg100: '0 0% 98%',
    bg200: '0 0% 95%',
    bg300: '0 0% 91%',
    bg400: '0 0% 86%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '0 0% 13%',
    text200: '0 0% 35%',
    text300: '0 0% 44%',
    text400: '0 0% 67%',
    text500: '0 0% 74%',
    text600: '0 0% 83%',
  },
  accent: {
    brand: '254 80% 68%',
    main000: '255 82% 63%',
    main100: '254 80% 68%',
    main200: '258 100% 75%',
    secondary100: '212 93% 45%',
  },
  semantic: {
    success100: '144 92% 38%',
    success200: '144 92% 32%',
    successBg: '144 70% 94%',
    warning100: '30 100% 46%',
    warning200: '31 79% 58%',
    warningBg: '46 100% 94%',
    danger000: '353 81% 48%',
    danger100: '353 81% 55%',
    danger200: '358 96% 63%',
    dangerBg: '353 100% 96%',
    danger900: '353 70% 92%',
    info100: '212 93% 45%',
    info200: '212 100% 50%',
    infoBg: '212 100% 96%',
  },
  border: {
    border100: '0 0% 89%',
    border200: '0 0% 88%',
    border300: '0 0% 83%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const obsidianDark: ThemeColors = {
  background: {
    bg000: '0 0% 16%',
    bg100: '0 0% 13%',
    bg200: '0 0% 10%',
    bg300: '0 0% 8%',
    bg400: '0 0% 5%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '0 0% 85%',
    text200: '0 0% 73%',
    text300: '0 0% 60%',
    text400: '0 0% 40%',
    text500: '0 0% 33%',
    text600: '0 0% 25%',
  },
  accent: {
    brand: '254 80% 68%',
    main000: '255 82% 63%',
    main100: '254 80% 68%',
    main200: '258 100% 75%',
    secondary100: '212 100% 50%',
  },
  semantic: {
    success100: '138 59% 54%',
    success200: '138 59% 60%',
    successBg: '138 24% 18%',
    warning100: '31 79% 58%',
    warning200: '59 64% 66%',
    warningBg: '46 24% 18%',
    danger000: '358 96% 58%',
    danger100: '358 96% 63%',
    danger200: '358 96% 69%',
    dangerBg: '353 22% 18%',
    danger900: '353 18% 24%',
    info100: '212 100% 50%',
    info200: '212 100% 58%',
    infoBg: '212 24% 18%',
  },
  border: {
    border100: '0 0% 16%',
    border200: '0 0% 21%',
    border300: '0 0% 25%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const obsidianTheme: ThemePreset = {
  id: 'obsidian',
  name: 'Obsidian',
  description: 'Default Obsidian-inspired grayscale with purple accent',
  light: obsidianLight,
  dark: obsidianDark,
}

// ============================================
// Cyber Neon 主题 - 赛博霓虹（青 / 品红）
// ============================================
// 设计理念：
// - 深夜靛蓝底 + 高饱和青蓝主色、品红辅助色，暗色下有明显霓虹光晕
// - 日间收敛为淡冰蓝底 + 深青主色，保留赛博气质但可长时间阅读

/**
 * 霓虹系主题共用的表现层增强。
 * 只消费主题变量，亮/暗两套自动跟随；用户自定义 CSS 排在后面，仍可覆盖。
 */
const NEON_EFFECTS = `/* Neon accents: gradient fills, glow, selection tint */
::selection {
  background: hsl(var(--accent-main-100) / 0.35);
  color: hsl(var(--text-100));
}
[class~='bg-accent-main-000'],
[class~='bg-accent-main-100'] {
  background-image: linear-gradient(135deg, hsl(var(--accent-main-100)), hsl(var(--accent-secondary-100)));
  box-shadow: 0 0 20px hsl(var(--accent-main-100) / 0.32);
}
[class~='bg-accent-main-000']:hover,
[class~='bg-accent-main-100']:hover {
  filter: brightness(1.1);
}
.markdown-content a {
  text-shadow: 0 0 12px hsl(var(--accent-main-100) / 0.35);
}`

const cyberNeonLight: ThemeColors = {
  background: {
    bg000: '190 60% 99%',
    bg100: '190 45% 97%',
    bg200: '195 35% 94%',
    bg300: '200 25% 90%',
    bg400: '205 20% 85%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '230 35% 14%',
    text200: '230 25% 32%',
    text300: '230 18% 46%',
    text400: '230 12% 58%',
    text500: '230 10% 70%',
    text600: '230 12% 82%',
  },
  accent: {
    brand: '190 90% 40%',
    main000: '190 95% 34%',
    main100: '190 95% 40%',
    main200: '190 95% 48%',
    secondary100: '315 80% 52%',
  },
  semantic: {
    success100: '160 70% 38%',
    success200: '160 65% 30%',
    successBg: '160 60% 94%',
    warning100: '38 95% 45%',
    warning200: '32 88% 38%',
    warningBg: '45 95% 93%',
    danger000: '350 75% 42%',
    danger100: '350 80% 52%',
    danger200: '350 85% 60%',
    dangerBg: '350 80% 95%',
    danger900: '350 60% 92%',
    info100: '205 90% 45%',
    info200: '205 90% 55%',
    infoBg: '205 90% 95%',
  },
  border: {
    border100: '200 30% 84%',
    border200: '200 25% 79%',
    border300: '200 22% 72%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const cyberNeonDark: ThemeColors = {
  background: {
    bg000: '245 40% 12%',
    bg100: '246 45% 8%',
    bg200: '248 50% 6%',
    bg300: '250 55% 4%',
    bg400: '252 60% 2%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '190 30% 93%',
    text200: '195 20% 74%',
    text300: '200 14% 58%',
    text400: '205 10% 46%',
    text500: '215 10% 36%',
    text600: '235 14% 26%',
  },
  accent: {
    brand: '187 100% 58%',
    main000: '187 95% 47%',
    main100: '187 100% 60%',
    main200: '180 100% 70%',
    secondary100: '315 100% 68%',
  },
  semantic: {
    success100: '158 90% 55%',
    success200: '158 85% 65%',
    successBg: '158 50% 14%',
    warning100: '40 100% 60%',
    warning200: '40 95% 70%',
    warningBg: '40 50% 14%',
    danger000: '350 95% 68%',
    danger100: '350 90% 62%',
    danger200: '350 95% 72%',
    dangerBg: '350 45% 15%',
    danger900: '350 40% 24%',
    info100: '200 100% 68%',
    info200: '200 100% 76%',
    infoBg: '200 50% 15%',
  },
  border: {
    border100: '240 22% 24%',
    border200: '240 20% 29%',
    border300: '240 18% 36%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const cyberNeonTheme: ThemePreset = {
  id: 'cyber-neon',
  name: 'Cyber Neon',
  description: 'Deep indigo with cyan and magenta neon glow',
  light: cyberNeonLight,
  dark: cyberNeonDark,
  css: NEON_EFFECTS,
}

// ============================================
// Phosphor 主题 - CRT 荧光绿
// ============================================
// 设计理念：
// - 老式绿色单色显示器：近黑绿底 + 磷光绿文字/主色
// - 日间改为淡绿纸张，像打印出来的终端记录

const phosphorLight: ThemeColors = {
  background: {
    bg000: '120 30% 99%',
    bg100: '120 25% 96%',
    bg200: '120 20% 93%',
    bg300: '120 16% 89%',
    bg400: '120 14% 84%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '140 40% 12%',
    text200: '140 28% 28%',
    text300: '140 20% 42%',
    text400: '140 15% 55%',
    text500: '140 12% 66%',
    text600: '140 12% 80%',
  },
  accent: {
    brand: '130 75% 32%',
    main000: '130 80% 26%',
    main100: '130 75% 33%',
    main200: '130 70% 40%',
    secondary100: '90 60% 40%',
  },
  semantic: {
    success100: '130 70% 32%',
    success200: '130 65% 26%',
    successBg: '130 60% 93%',
    warning100: '40 85% 42%',
    warning200: '35 80% 35%',
    warningBg: '45 85% 92%',
    danger000: '0 65% 40%',
    danger100: '0 70% 50%',
    danger200: '0 72% 58%',
    dangerBg: '0 70% 95%',
    danger900: '0 55% 92%',
    info100: '190 70% 38%',
    info200: '190 65% 48%',
    infoBg: '190 70% 94%',
  },
  border: {
    border100: '130 18% 84%',
    border200: '130 16% 78%',
    border300: '130 14% 70%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const phosphorDark: ThemeColors = {
  background: {
    bg000: '150 40% 9%',
    bg100: '150 45% 6%',
    bg200: '150 50% 4%',
    bg300: '150 55% 3%',
    bg400: '150 60% 2%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '120 60% 82%',
    text200: '120 45% 66%',
    text300: '120 35% 52%',
    text400: '120 28% 42%',
    text500: '120 22% 34%',
    text600: '130 20% 26%',
  },
  accent: {
    brand: '120 100% 55%',
    main000: '120 90% 45%',
    main100: '120 100% 58%',
    main200: '120 100% 68%',
    secondary100: '80 90% 55%',
  },
  semantic: {
    success100: '130 90% 55%',
    success200: '130 85% 65%',
    successBg: '130 45% 12%',
    warning100: '45 95% 60%',
    warning200: '45 90% 70%',
    warningBg: '45 40% 12%',
    danger000: '5 90% 65%',
    danger100: '5 85% 60%',
    danger200: '5 90% 70%',
    dangerBg: '5 40% 13%',
    danger900: '5 35% 22%',
    info100: '180 85% 60%',
    info200: '180 85% 70%',
    infoBg: '180 40% 12%',
  },
  border: {
    border100: '140 25% 20%',
    border200: '140 22% 26%',
    border300: '140 20% 33%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const phosphorTheme: ThemePreset = {
  id: 'phosphor',
  name: 'Phosphor',
  description: 'Retro CRT green terminal, monochrome and geeky',
  light: phosphorLight,
  dark: phosphorDark,
  css: NEON_EFFECTS,
}

// ============================================
// Synthwave 主题 - 紫粉合成波
// ============================================

const synthwaveLight: ThemeColors = {
  background: {
    bg000: '300 40% 99%',
    bg100: '300 30% 97%',
    bg200: '300 24% 94%',
    bg300: '300 20% 90%',
    bg400: '295 16% 85%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '280 35% 14%',
    text200: '280 24% 32%',
    text300: '280 16% 46%',
    text400: '280 12% 58%',
    text500: '280 10% 70%',
    text600: '280 10% 82%',
  },
  accent: {
    brand: '320 80% 45%',
    main000: '320 85% 38%',
    main100: '320 80% 45%',
    main200: '320 78% 52%',
    secondary100: '45 90% 40%',
  },
  semantic: {
    success100: '150 65% 36%',
    success200: '150 60% 28%',
    successBg: '150 55% 94%',
    warning100: '38 92% 44%',
    warning200: '32 86% 37%',
    warningBg: '45 92% 92%',
    danger000: '355 70% 42%',
    danger100: '355 75% 52%',
    danger200: '355 80% 60%',
    dangerBg: '355 75% 95%',
    danger900: '355 55% 92%',
    info100: '205 85% 45%',
    info200: '205 85% 55%',
    infoBg: '205 85% 95%',
  },
  border: {
    border100: '300 18% 85%',
    border200: '300 16% 80%',
    border300: '300 14% 73%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const synthwaveDark: ThemeColors = {
  background: {
    bg000: '268 45% 12%',
    bg100: '269 50% 8%',
    bg200: '270 55% 6%',
    bg300: '272 60% 4%',
    bg400: '274 65% 2%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '300 30% 94%',
    text200: '300 20% 76%',
    text300: '300 14% 60%',
    text400: '300 10% 48%',
    text500: '290 10% 38%',
    text600: '270 12% 27%',
  },
  accent: {
    brand: '320 100% 68%',
    main000: '320 95% 56%',
    main100: '320 100% 68%',
    main200: '315 100% 76%',
    secondary100: '45 100% 62%',
  },
  semantic: {
    success100: '150 85% 55%',
    success200: '150 80% 65%',
    successBg: '150 45% 14%',
    warning100: '45 100% 62%',
    warning200: '45 95% 72%',
    warningBg: '45 45% 14%',
    danger000: '355 100% 68%',
    danger100: '355 95% 62%',
    danger200: '355 100% 72%',
    dangerBg: '355 45% 15%',
    danger900: '355 40% 24%',
    info100: '200 100% 68%',
    info200: '200 100% 76%',
    infoBg: '200 45% 15%',
  },
  border: {
    border100: '275 30% 24%',
    border200: '275 28% 30%',
    border300: '275 25% 38%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const synthwaveTheme: ThemePreset = {
  id: 'synthwave',
  name: 'Synthwave',
  description: 'Neon pink and amber on deep violet',
  light: synthwaveLight,
  dark: synthwaveDark,
  css: NEON_EFFECTS,
}

// ============================================
// Tokyo Night 主题 - 深夜蓝紫
// ============================================

const tokyoNightLight: ThemeColors = {
  background: {
    bg000: '220 40% 99%',
    bg100: '220 32% 97%',
    bg200: '222 26% 94%',
    bg300: '224 20% 90%',
    bg400: '226 16% 85%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '225 30% 14%',
    text200: '225 22% 32%',
    text300: '225 16% 46%',
    text400: '225 12% 58%',
    text500: '225 10% 70%',
    text600: '225 10% 82%',
  },
  accent: {
    brand: '220 85% 45%',
    main000: '220 90% 38%',
    main100: '220 85% 45%',
    main200: '220 85% 53%',
    secondary100: '265 65% 55%',
  },
  semantic: {
    success100: '145 65% 36%',
    success200: '145 60% 28%',
    successBg: '145 55% 94%',
    warning100: '38 92% 44%',
    warning200: '32 86% 37%',
    warningBg: '45 92% 92%',
    danger000: '355 70% 42%',
    danger100: '355 75% 52%',
    danger200: '355 80% 60%',
    dangerBg: '355 75% 95%',
    danger900: '355 55% 92%',
    info100: '205 85% 45%',
    info200: '205 85% 55%',
    infoBg: '205 85% 95%',
  },
  border: {
    border100: '222 22% 85%',
    border200: '222 18% 80%',
    border300: '222 15% 73%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const tokyoNightDark: ThemeColors = {
  background: {
    bg000: '235 22% 19%',
    bg100: '235 24% 15%',
    bg200: '236 26% 12%',
    bg300: '237 28% 10%',
    bg400: '238 30% 7%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '220 30% 92%',
    text200: '220 18% 74%',
    text300: '220 12% 58%',
    text400: '220 10% 48%',
    text500: '225 10% 38%',
    text600: '230 12% 28%',
  },
  accent: {
    brand: '220 100% 72%',
    main000: '220 95% 60%',
    main100: '220 100% 72%',
    main200: '210 100% 78%',
    secondary100: '265 85% 76%',
  },
  semantic: {
    success100: '145 70% 60%',
    success200: '145 65% 70%',
    successBg: '145 40% 14%',
    warning100: '40 95% 65%',
    warning200: '40 90% 74%',
    warningBg: '40 35% 14%',
    danger000: '355 90% 68%',
    danger100: '355 85% 62%',
    danger200: '355 90% 72%',
    dangerBg: '355 35% 15%',
    danger900: '355 30% 24%',
    info100: '205 95% 70%',
    info200: '205 95% 78%',
    infoBg: '205 40% 15%',
  },
  border: {
    border100: '230 15% 25%',
    border200: '230 14% 30%',
    border300: '230 12% 38%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const tokyoNightTheme: ThemePreset = {
  id: 'tokyo-night',
  name: 'Tokyo Night',
  description: 'Neon blue and violet on midnight navy',
  light: tokyoNightLight,
  dark: tokyoNightDark,
}

// ============================================
// Hazard 主题 - 警示黄 + 电光青
// ============================================
// 设计理念：
// - 近黑底 + 工业警示黄，辅助色用电光青，Cyberpunk 2077 预告片那种味道

const hazardLight: ThemeColors = {
  background: {
    bg000: '48 60% 99%',
    bg100: '48 45% 97%',
    bg200: '48 35% 94%',
    bg300: '48 28% 90%',
    bg400: '48 22% 85%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '40 30% 14%',
    text200: '40 22% 32%',
    text300: '40 16% 46%',
    text400: '40 12% 58%',
    text500: '40 10% 70%',
    text600: '40 10% 82%',
  },
  accent: {
    brand: '42 100% 42%',
    main000: '42 100% 32%',
    main100: '42 100% 38%',
    main200: '42 100% 44%',
    secondary100: '190 80% 35%',
  },
  semantic: {
    success100: '150 65% 34%',
    success200: '150 60% 27%',
    successBg: '150 55% 93%',
    warning100: '40 100% 38%',
    warning200: '35 95% 32%',
    warningBg: '45 100% 92%',
    danger000: '0 72% 42%',
    danger100: '0 78% 52%',
    danger200: '0 82% 60%',
    dangerBg: '0 75% 95%',
    danger900: '0 55% 92%',
    info100: '190 80% 38%',
    info200: '190 76% 46%',
    infoBg: '190 70% 94%',
  },
  border: {
    border100: '48 20% 84%',
    border200: '48 18% 78%',
    border300: '48 16% 70%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 0%',
  },
}

const hazardDark: ThemeColors = {
  background: {
    bg000: '45 8% 14%',
    bg100: '42 9% 10%',
    bg200: '40 10% 8%',
    bg300: '38 11% 6%',
    bg400: '36 12% 4%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '45 30% 94%',
    text200: '45 18% 76%',
    text300: '45 12% 60%',
    text400: '45 9% 47%',
    text500: '42 8% 36%',
    text600: '40 8% 26%',
  },
  accent: {
    brand: '48 100% 55%',
    main000: '45 100% 45%',
    main100: '48 100% 58%',
    main200: '45 100% 68%',
    secondary100: '185 100% 60%',
  },
  semantic: {
    success100: '150 90% 55%',
    success200: '150 85% 65%',
    successBg: '150 45% 12%',
    warning100: '48 100% 62%',
    warning200: '48 95% 72%',
    warningBg: '48 45% 12%',
    danger000: '0 100% 67%',
    danger100: '0 95% 60%',
    danger200: '0 100% 70%',
    dangerBg: '0 45% 13%',
    danger900: '0 40% 22%',
    info100: '185 100% 65%',
    info200: '185 100% 72%',
    infoBg: '185 45% 12%',
  },
  border: {
    border100: '45 12% 20%',
    border200: '45 10% 26%',
    border300: '45 9% 34%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 0%',
  },
}

export const hazardTheme: ThemePreset = {
  id: 'hazard',
  name: 'Hazard',
  description: 'Industrial warning yellow with electric cyan',
  light: hazardLight,
  dark: hazardDark,
  css: NEON_EFFECTS,
}

// ============================================
// Vaporwave 主题 - 蒸汽波粉紫
// ============================================

const vaporwaveLight: ThemeColors = {
  background: {
    bg000: '300 50% 99%',
    bg100: '300 40% 97%',
    bg200: '295 30% 94%',
    bg300: '290 25% 90%',
    bg400: '285 20% 86%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '285 30% 14%',
    text200: '285 22% 32%',
    text300: '285 16% 46%',
    text400: '285 12% 58%',
    text500: '285 10% 70%',
    text600: '285 10% 82%',
  },
  accent: {
    brand: '320 80% 45%',
    main000: '320 85% 38%',
    main100: '320 80% 45%',
    main200: '320 80% 52%',
    secondary100: '200 70% 42%',
  },
  semantic: {
    success100: '160 65% 34%',
    success200: '160 60% 27%',
    successBg: '160 55% 93%',
    warning100: '40 92% 42%',
    warning200: '35 86% 35%',
    warningBg: '45 92% 92%',
    danger000: '350 72% 42%',
    danger100: '350 78% 52%',
    danger200: '350 82% 60%',
    dangerBg: '350 75% 95%',
    danger900: '350 55% 92%',
    info100: '200 80% 40%',
    info200: '200 76% 48%',
    infoBg: '200 80% 94%',
  },
  border: {
    border100: '290 20% 84%',
    border200: '290 18% 78%',
    border300: '290 16% 70%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

const vaporwaveDark: ThemeColors = {
  background: {
    bg000: '265 45% 13%',
    bg100: '267 50% 9%',
    bg200: '269 55% 7%',
    bg300: '271 60% 5%',
    bg400: '273 65% 3%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '300 30% 95%',
    text200: '300 20% 78%',
    text300: '300 14% 62%',
    text400: '295 10% 50%',
    text500: '285 10% 39%',
    text600: '270 12% 28%',
  },
  accent: {
    brand: '300 100% 70%',
    main000: '320 100% 55%',
    main100: '330 100% 68%',
    main200: '330 100% 78%',
    secondary100: '180 100% 64%',
  },
  semantic: {
    success100: '160 90% 58%',
    success200: '160 85% 68%',
    successBg: '160 45% 13%',
    warning100: '45 100% 62%',
    warning200: '45 95% 72%',
    warningBg: '45 45% 13%',
    danger000: '350 95% 68%',
    danger100: '350 92% 62%',
    danger200: '350 95% 72%',
    dangerBg: '350 40% 14%',
    danger900: '350 35% 22%',
    info100: '190 100% 68%',
    info200: '190 100% 76%',
    infoBg: '190 45% 14%',
  },
  border: {
    border100: '270 35% 22%',
    border200: '270 32% 28%',
    border300: '270 30% 36%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 100%',
  },
}

export const vaporwaveTheme: ThemePreset = {
  id: 'vaporwave',
  name: 'Vaporwave',
  description: 'Pastel pink and cyan on deep violet',
  light: vaporwaveLight,
  dark: vaporwaveDark,
  css: NEON_EFFECTS,
}

// ============================================
// Ember 主题 - 琥珀 CRT
// ============================================

const emberLight: ThemeColors = {
  background: {
    bg000: '35 60% 99%',
    bg100: '35 45% 97%',
    bg200: '35 35% 94%',
    bg300: '35 28% 90%',
    bg400: '35 22% 85%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '25 30% 14%',
    text200: '25 22% 32%',
    text300: '25 16% 46%',
    text400: '25 12% 58%',
    text500: '25 10% 70%',
    text600: '25 10% 82%',
  },
  accent: {
    brand: '28 95% 40%',
    main000: '28 95% 34%',
    main100: '28 95% 40%',
    main200: '28 95% 48%',
    secondary100: '0 70% 48%',
  },
  semantic: {
    success100: '140 60% 34%',
    success200: '140 55% 27%',
    successBg: '140 50% 93%',
    warning100: '38 95% 42%',
    warning200: '33 88% 35%',
    warningBg: '45 92% 92%',
    danger000: '5 72% 42%',
    danger100: '5 78% 52%',
    danger200: '5 82% 60%',
    dangerBg: '5 75% 95%',
    danger900: '5 55% 92%',
    info100: '200 60% 40%',
    info200: '200 58% 48%',
    infoBg: '200 60% 94%',
  },
  border: {
    border100: '30 20% 84%',
    border200: '30 18% 78%',
    border300: '30 16% 70%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 0%',
  },
}

const emberDark: ThemeColors = {
  background: {
    bg000: '25 15% 11%',
    bg100: '22 16% 8%',
    bg200: '20 18% 6%',
    bg300: '18 20% 4%',
    bg400: '16 22% 2%',
  },
  text: {
    text000: '0 0% 100%',
    text100: '35 40% 90%',
    text200: '35 25% 72%',
    text300: '35 18% 58%',
    text400: '30 15% 46%',
    text500: '25 12% 36%',
    text600: '22 10% 26%',
  },
  accent: {
    brand: '30 100% 55%',
    main000: '28 100% 45%',
    main100: '30 100% 58%',
    main200: '35 100% 68%',
    secondary100: '0 90% 62%',
  },
  semantic: {
    success100: '140 70% 52%',
    success200: '140 65% 62%',
    successBg: '140 35% 12%',
    warning100: '42 100% 60%',
    warning200: '42 95% 70%',
    warningBg: '42 40% 12%',
    danger000: '0 95% 65%',
    danger100: '0 90% 60%',
    danger200: '0 95% 70%',
    dangerBg: '0 40% 13%',
    danger900: '0 35% 22%',
    info100: '200 85% 62%',
    info200: '200 80% 72%',
    infoBg: '200 35% 13%',
  },
  border: {
    border100: '25 15% 20%',
    border200: '25 14% 26%',
    border300: '25 12% 34%',
  },
  special: {
    alwaysBlack: '0 0% 0%',
    alwaysWhite: '0 0% 100%',
    oncolor100: '0 0% 0%',
  },
}

export const emberTheme: ThemePreset = {
  id: 'ember',
  name: 'Ember',
  description: 'Amber CRT glow with a red afterburn',
  light: emberLight,
  dark: emberDark,
  css: NEON_EFFECTS,
}

// ============================================
// Theme Registry
// ============================================

export const builtinThemes: ThemePreset[] = [
  eucalyptusTheme,
  claudeTheme,
  breezeTheme,
  sakuraTheme,
  oceanTheme,
  draculaTheme,
  obsidianTheme,
  cyberNeonTheme,
  phosphorTheme,
  synthwaveTheme,
  tokyoNightTheme,
  hazardTheme,
  vaporwaveTheme,
  emberTheme,
]

// ============================================
// 自定义主题注册表（OpenCode 官方主题 JSON 导入的落点）
// 持久化由 themeStore 承担（customThemes 键），这里只是运行时注册表
// ============================================

const customThemes = new Map<string, ThemePreset>()

export function registerCustomTheme(preset: ThemePreset): void {
  customThemes.set(preset.id, preset)
}

export function unregisterCustomTheme(id: string): void {
  customThemes.delete(id)
}

export function listCustomThemes(): ThemePreset[] {
  return [...customThemes.values()]
}

export function getThemePreset(id: string): ThemePreset | undefined {
  return builtinThemes.find(t => t.id === id) ?? customThemes.get(id)
}

/**
 * 将 ThemeColors 转换为 CSS 变量赋值字符串
 */
export function themeColorsToCSSVars(theme: ThemeColors): string {
  const lines: string[] = []

  // Background
  lines.push(`--bg-000: ${theme.background.bg000};`)
  lines.push(`--bg-100: ${theme.background.bg100};`)
  lines.push(`--bg-200: ${theme.background.bg200};`)
  lines.push(`--bg-300: ${theme.background.bg300};`)
  lines.push(`--bg-400: ${theme.background.bg400};`)

  // Text
  lines.push(`--text-000: ${theme.text.text000};`)
  lines.push(`--text-100: ${theme.text.text100};`)
  lines.push(`--text-200: ${theme.text.text200};`)
  lines.push(`--text-300: ${theme.text.text300};`)
  lines.push(`--text-400: ${theme.text.text400};`)
  lines.push(`--text-500: ${theme.text.text500};`)
  lines.push(`--text-600: ${theme.text.text600};`)

  // Accent
  lines.push(`--accent-brand: ${theme.accent.brand};`)
  lines.push(`--accent-main-000: ${theme.accent.main000};`)
  lines.push(`--accent-main-100: ${theme.accent.main100};`)
  lines.push(`--accent-main-200: ${theme.accent.main200};`)
  lines.push(`--accent-secondary-100: ${theme.accent.secondary100};`)

  // Semantic
  lines.push(`--success-100: ${theme.semantic.success100};`)
  lines.push(`--success-200: ${theme.semantic.success200};`)
  lines.push(`--success-bg: ${theme.semantic.successBg};`)
  lines.push(`--warning-100: ${theme.semantic.warning100};`)
  lines.push(`--warning-200: ${theme.semantic.warning200};`)
  lines.push(`--warning-bg: ${theme.semantic.warningBg};`)
  lines.push(`--danger-000: ${theme.semantic.danger000};`)
  lines.push(`--danger-100: ${theme.semantic.danger100};`)
  lines.push(`--danger-200: ${theme.semantic.danger200};`)
  lines.push(`--danger-bg: ${theme.semantic.dangerBg};`)
  lines.push(`--danger-900: ${theme.semantic.danger900};`)
  lines.push(`--info-100: ${theme.semantic.info100};`)
  lines.push(`--info-200: ${theme.semantic.info200};`)
  lines.push(`--info-bg: ${theme.semantic.infoBg};`)

  // Border
  lines.push(`--border-100: ${theme.border.border100};`)
  lines.push(`--border-200: ${theme.border.border200};`)
  lines.push(`--border-300: ${theme.border.border300};`)

  // Special
  if (theme.special) {
    if (theme.special.alwaysBlack) lines.push(`--always-black: ${theme.special.alwaysBlack};`)
    if (theme.special.alwaysWhite) lines.push(`--always-white: ${theme.special.alwaysWhite};`)
    if (theme.special.oncolor100) lines.push(`--oncolor-100: ${theme.special.oncolor100};`)
  }

  return lines.join('\n  ')
}
