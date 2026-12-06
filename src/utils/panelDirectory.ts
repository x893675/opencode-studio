// ============================================
// 右侧面板 / 文件树 / 变更面板的目录解析
//
// 面板的数据必须绑定「当前标签页里聚焦 pane 的会话」，
// 而不是全局的 currentDirectory。全局目录只在没有会话的场合
// （工具标签、空标签、起始屏）兜底，否则会出现「会话 A 的面板
// 显示项目 B 的目录」，并在目录失效时报 Directory not found。
// ============================================

export type PanelDirectorySource = 'session' | 'tab' | 'global' | 'none'

export interface PanelDirectoryInput {
  /** 聚焦 pane 的会话目录（session-first，调用方已按 serverId 解析） */
  sessionDirectory?: string
  /** 标签上下文记录的目录：会话索引/事件未就绪时的兜底 */
  tabDirectory?: string
  /** 全局当前项目目录，只给没有会话的场合用 */
  globalDirectory?: string
  /** 当前标签是不是对话标签 */
  isChatTab: boolean
  /** 聚焦 pane 是否挂着会话 */
  hasSession: boolean
}

export interface PanelDirectoryResult {
  directory?: string
  source: PanelDirectorySource
}

function clean(directory?: string | null): string | undefined {
  const trimmed = directory?.trim()
  return trimmed ? trimmed : undefined
}

export function resolvePanelDirectory(input: PanelDirectoryInput): PanelDirectoryResult {
  const sessionDirectory = clean(input.sessionDirectory)
  const tabDirectory = clean(input.tabDirectory)
  const globalDirectory = clean(input.globalDirectory)

  if (input.hasSession) {
    // 有会话时只看会话自身的目录；解析不出来时宁可空着（面板显示「未绑定目录」），
    // 也不能借全局项目——那正是串目录的来源。
    if (sessionDirectory) return { directory: sessionDirectory, source: 'session' }
    if (tabDirectory) return { directory: tabDirectory, source: 'tab' }
    return { source: 'none' }
  }

  if (input.isChatTab) {
    if (tabDirectory) return { directory: tabDirectory, source: 'tab' }
    if (globalDirectory) return { directory: globalDirectory, source: 'global' }
    return { source: 'none' }
  }

  // 工具标签 / 空标签：没有会话可绑，退回全局项目
  if (globalDirectory) return { directory: globalDirectory, source: 'global' }
  return { source: 'none' }
}
