import type { ReactNode } from 'react'

/**
 * 工具页的布局原语。
 *
 * 工具页活在 pane 里，宽度由分栏决定而不是视口，所以这里全部用容器查询
 * （`@container` / `@min-[...]`）。用 `sm:` / `lg:` 这类视口断点会在
 * 「宽屏 + 窄分栏」时判错。
 */

/** 可滚动页面：内容可能超过一屏的工具（密码、时间戳） */
export function ToolScroll({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className={`@container mx-auto w-full max-w-5xl px-5 py-4 ${className}`}>{children}</div>
    </div>
  )
}

/** 撑满页面：编辑器类工具吃掉剩余高度，自己不滚动 */
export function ToolFill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`@container flex h-full min-h-0 flex-col ${className}`}>{children}</div>
}

/** 左参数 / 右结果的工作台；容器窄于 720px 时退化成单列 */
export function ToolWorkspace({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className="@container">
      <div className={`grid gap-5 @min-[720px]:grid-cols-[360px_minmax(0,1fr)] @min-[720px]:items-start ${className}`}>
        {children}
      </div>
    </div>
  )
}

/** 结果栏：宽容器下跟随滚动常驻，窄容器下排到参数上方 */
export function ToolResultColumn({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 @max-[719px]:order-first @min-[720px]:sticky @min-[720px]:top-0 ${className}`}>
      {children}
    </div>
  )
}

/** 参数分组：用留白与细线分隔，不再套卡片 */
export function ToolGroup({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`border-t border-border-200/40 pt-3 first:border-t-0 first:pt-0 ${className}`}>
      <div className="mb-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[length:var(--fs-xxs)] font-semibold uppercase tracking-wider text-text-400/75">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-[length:var(--fs-xs)] leading-relaxed text-text-400">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

/** 表单行：左标签右控件，窄容器自动堆叠 */
export function ToolRow({
  label,
  hint,
  children,
  htmlFor,
  className = '',
}: {
  label: string
  hint?: string
  children: ReactNode
  htmlFor?: string
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-start gap-x-3 gap-y-1.5 py-1 ${className}`}>
      {/* 多行控件（分段选择换行时）标签贴首行，不跟着控件垂直居中 */}
      <label
        htmlFor={htmlFor}
        title={hint}
        className="w-[92px] shrink-0 pt-1.5 text-[length:var(--fs-sm)] text-text-300"
      >
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** 结果块：整页唯一的高权重容器，标题行放复制/重新生成等动作 */
export function ResultWell({
  title,
  actions,
  children,
  className = '',
  bodyClassName = '',
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <div className={`min-w-0 overflow-hidden rounded-xl border border-border-200/50 bg-bg-000/70 ${className}`}>
      {(title || actions) && (
        <div className="flex h-9 items-center gap-2 border-b border-border-200/40 pl-4 pr-1.5">
          <span className="min-w-0 flex-1 truncate text-[length:var(--fs-xs)] text-text-400">{title}</span>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className={`px-4 py-3 ${bodyClassName}`}>{children}</div>
    </div>
  )
}

/** 模式切换：一页一工具时用来替换「三块并列的卡片」 */
export function ToolModeNav<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: Array<{ value: T; label: string; icon?: ReactNode }>
  onChange: (next: T) => void
  label: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-bg-200/50 p-1"
    >
      {options.map(option => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[length:var(--fs-sm)] transition-colors ${
              active ? 'bg-bg-000 text-text-100 shadow-sm' : 'text-text-400 hover:text-text-200'
            }`}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
