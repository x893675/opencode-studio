import type { ComponentType } from 'react'
import { BracesIcon, CalendarClockIcon, KeyIcon, type IconProps } from '../../components/Icons'
import type { ToolId } from './toolIds'

export interface ToolMeta {
  icon: ComponentType<IconProps>
  /** tools namespace 下的 key（不含 namespace 前缀） */
  titleKey: string
  descriptionKey: string
  /** 下载/导出时的默认文件名前缀，也为标签栏提供稳定的语义 id */
  slug: string
}

/** 工具页的静态元信息：dock、标签栏、命令面板共用，不触发工具代码加载 */
export const TOOL_META: Record<ToolId, ToolMeta> = {
  password: {
    icon: KeyIcon,
    titleKey: 'password.title',
    descriptionKey: 'password.description',
    slug: 'password',
  },
  format: {
    icon: BracesIcon,
    titleKey: 'format.title',
    descriptionKey: 'format.description',
    slug: 'format',
  },
  timestamp: {
    icon: CalendarClockIcon,
    titleKey: 'timestamp.title',
    descriptionKey: 'timestamp.description',
    slug: 'timestamp',
  },
}
