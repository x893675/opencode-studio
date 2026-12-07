/**
 * 设置里可选的字体栈。
 *
 * 应用不打包也不下载字体：这里只提供一堆带中文回退的 font-family 栈，
 * 字体本体要么系统已安装，要么用户自己在自定义 CSS 里 @import。
 */

export interface FontFamilyOption {
  id: string
  /** 字体专名，不翻译 */
  label: string
  /** CSS font-family 值；空串 = 沿用主题默认栈 */
  stack: string
}

const CJK_SANS = "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei'"
const CJK_MONO = "'Noto Sans Mono CJK SC'"
const GENERIC_SANS = 'system-ui, sans-serif'

export const UI_FONT_OPTIONS: FontFamilyOption[] = [
  { id: 'default', label: 'System Default', stack: '' },
  {
    id: 'inter',
    label: 'Inter',
    stack: `'Inter', ${CJK_SANS}, ${GENERIC_SANS}`,
  },
  {
    id: 'geist',
    label: 'Geist',
    stack: `'Geist', 'Inter', ${CJK_SANS}, ${GENERIC_SANS}`,
  },
  {
    id: 'source-han',
    label: 'Source Han Sans',
    stack: `'Source Han Sans SC', ${CJK_SANS}, ${GENERIC_SANS}`,
  },
  {
    id: 'sarasa',
    label: 'Sarasa Gothic',
    stack: `'Sarasa Gothic SC', 'Sarasa UI SC', ${CJK_SANS}, ${GENERIC_SANS}`,
  },
  {
    id: 'lxgw-wenkai',
    label: 'LXGW WenKai',
    stack: `'LXGW WenKai', 'LXGW WenKai Screen', 'Kaiti SC', 'STKaiti', 'Noto Serif SC', serif`,
  },
  {
    id: 'pingfang',
    label: 'PingFang SC',
    stack: `'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', ${GENERIC_SANS}`,
  },
  {
    id: 'helvetica',
    label: 'Helvetica Neue',
    stack: `'Helvetica Neue', Helvetica, ${CJK_SANS}, sans-serif`,
  },
]

export const MONO_FONT_OPTIONS: FontFamilyOption[] = [
  { id: 'default', label: 'System Default', stack: '' },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    stack: `'JetBrains Mono', 'Fira Code', 'SF Mono', Menlo, Consolas, ${CJK_MONO}, monospace`,
  },
  {
    id: 'fira-code',
    label: 'Fira Code',
    stack: `'Fira Code', 'JetBrains Mono', 'SF Mono', Menlo, Consolas, ${CJK_MONO}, monospace`,
  },
  {
    id: 'ibm-plex-mono',
    label: 'IBM Plex Mono',
    stack: `'IBM Plex Mono', 'JetBrains Mono', Menlo, Consolas, ${CJK_MONO}, monospace`,
  },
  {
    id: 'cascadia',
    label: 'Cascadia Code',
    stack: `'Cascadia Code', 'Cascadia Mono', Consolas, ${CJK_MONO}, monospace`,
  },
  {
    id: 'sf-mono',
    label: 'SF Mono',
    stack: `'SF Mono', 'SFMono-Regular', Menlo, Consolas, ${CJK_MONO}, monospace`,
  },
  {
    id: 'iosevka',
    label: 'Iosevka',
    stack: `'Iosevka', 'Iosevka Term', 'JetBrains Mono', Menlo, Consolas, ${CJK_MONO}, monospace`,
  },
  {
    id: 'victor-mono',
    label: 'Victor Mono',
    stack: `'Victor Mono', 'JetBrains Mono', Menlo, Consolas, ${CJK_MONO}, monospace`,
  },
  {
    id: 'sarasa-mono',
    label: 'Sarasa Mono',
    stack: `'Sarasa Mono SC', ${CJK_MONO}, 'JetBrains Mono', Menlo, Consolas, monospace`,
  },
]
