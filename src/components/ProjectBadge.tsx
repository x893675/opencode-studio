import { FolderIcon } from './Icons'

interface ProjectBadgeProps {
  /** 项目显示名（已解析别名） */
  name: string
  /** git 项目显示首字母，其它（普通目录）显示文件夹图标 */
  isGit?: boolean
  /** 边长（px），默认与侧栏一致 */
  size?: number
  className?: string
}

/**
 * 项目徽标：侧栏项目行与标签栏共用，避免两处样式漂移。
 * 文案仍由调用方负责（`title` / `aria-label`），徽标本身对读屏隐藏。
 */
export function ProjectBadge({ name, isGit = true, size = 20, className = '' }: ProjectBadgeProps) {
  const initial =
    name
      .replace(/^[.-]+/, '')
      .slice(0, 1)
      .toUpperCase() || '·'

  return (
    <span
      aria-hidden="true"
      data-project-badge
      className={`shrink-0 flex items-center justify-center rounded-[5px] font-bold ${
        isGit ? 'bg-accent-main-100/10 text-accent-main-100' : 'bg-bg-300 text-text-300'
      } ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size / 2)) }}
    >
      {isGit ? initial : <FolderIcon size={Math.max(10, Math.round(size * 0.65))} className="text-text-400" />}
    </span>
  )
}
