/**
 * 工具页标识。
 *
 * 这个模块刻意不依赖 React / store / 任何运行时能力：
 * 标签持久化、路由解析、标签 store 都要读它，放在这里避免循环依赖。
 */
export const TOOL_IDS = ['password', 'format', 'timestamp'] as const

export type ToolId = (typeof TOOL_IDS)[number]

export function isToolId(value: unknown): value is ToolId {
  return typeof value === 'string' && (TOOL_IDS as readonly string[]).includes(value)
}
