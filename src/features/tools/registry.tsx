import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { ToolId } from './toolIds'

/**
 * 工具页按需加载：yaml / smol-toml / noble 系列只跟着各自的 chunk 走，
 * 主包不因为 dock 上多了三个图标而变大。
 */
const PasswordTool = lazy(() => import('./password/PasswordTool').then(module => ({ default: module.PasswordTool })))
const FormatTool = lazy(() => import('./format/FormatTool').then(module => ({ default: module.FormatTool })))
const TimestampTool = lazy(() =>
  import('./timestamp/TimestampTool').then(module => ({ default: module.TimestampTool })),
)

export const TOOL_COMPONENTS: Record<ToolId, LazyExoticComponent<ComponentType>> = {
  password: PasswordTool,
  format: FormatTool,
  timestamp: TimestampTool,
}
