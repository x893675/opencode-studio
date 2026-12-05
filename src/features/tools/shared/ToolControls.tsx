import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckIcon, CopyIcon } from '../../../components/Icons'
import { clipboardErrorHandler, copyTextToClipboard } from '../../../utils'

/** 复制按钮：图标 + 文案，成功后就地反馈 1.5s */
export function CopyAction({
  text,
  label,
  copiedLabel,
  className = '',
}: {
  text: string | (() => string)
  label: string
  copiedLabel: string
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    },
    [],
  )

  const handleClick = useCallback(async () => {
    try {
      await copyTextToClipboard(typeof text === 'function' ? text() : text)
      setCopied(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => setCopied(false), 1500)
    } catch (error) {
      clipboardErrorHandler('copy', error)
    }
  }, [text])

  return (
    <button
      type="button"
      onClick={handleClick}
      data-tool-copy
      className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[length:var(--fs-xs)] transition-colors ${
        copied ? 'text-success-100' : 'text-text-400 hover:bg-bg-200 hover:text-text-100'
      } ${className}`}
    >
      {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  )
}

/** 区块卡片：标题 + 可选说明 + 右侧操作 */
export function ToolSection({
  title,
  description,
  actions,
  children,
}: {
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-border-200/50 bg-bg-100/60 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[length:var(--fs-sm)] font-semibold text-text-100">{title}</h2>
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

/** 表单行：左标签右控件（窄屏自动堆叠） */
export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string
  hint?: string
  children: ReactNode
  htmlFor?: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-1.5">
      <label htmlFor={htmlFor} className="w-28 shrink-0 text-[length:var(--fs-sm)] text-text-300" title={hint}>
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <label
      className={`inline-flex select-none items-center gap-1.5 text-[length:var(--fs-sm)] ${
        disabled ? 'cursor-not-allowed text-text-500' : 'cursor-pointer text-text-300'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={event => onChange(event.target.checked)}
        className="size-3.5 rounded border-border-200 bg-bg-000 accent-[hsl(var(--accent-main-100))]"
      />
      <span>{label}</span>
    </label>
  )
}

/** 分段选择：少量互斥选项（算法 / 编码 / 单位） */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: Array<{ value: T; label: string; disabled?: boolean }>
  onChange: (next: T) => void
  label: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-bg-200/60 p-0.5"
    >
      {options.map(option => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={`h-6 rounded-md px-2 text-[length:var(--fs-xs)] transition-colors ${
              active
                ? 'bg-bg-000 text-text-100 shadow-sm'
                : option.disabled
                  ? 'cursor-not-allowed text-text-500'
                  : 'text-text-400 hover:text-text-200'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export const toolInputClass =
  'h-8 rounded-md border border-border-200/70 bg-bg-000 px-2 text-[length:var(--fs-sm)] text-text-100 outline-none focus:border-accent-main-100'
export const toolTextareaClass =
  'w-full resize-y rounded-lg border border-border-200/70 bg-bg-000 p-3 font-mono text-[length:var(--fs-xs)] leading-relaxed text-text-100 outline-none focus:border-accent-main-100'
export const toolSelectClass =
  'h-8 rounded-md border border-border-200/70 bg-bg-000 px-2 text-[length:var(--fs-sm)] text-text-100 outline-none focus:border-accent-main-100'
