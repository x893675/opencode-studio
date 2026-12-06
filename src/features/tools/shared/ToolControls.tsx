import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckIcon, CopyIcon } from '../../../components/Icons'
import { clipboardErrorHandler, copyTextToClipboard } from '../../../utils'

/** 复制按钮：图标 + 文案，成功后就地反馈 1.5s */
export function CopyAction({
  text,
  label,
  copiedLabel,
  title,
  className = '',
}: {
  text: string | (() => string)
  label: string
  copiedLabel: string
  title?: string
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
      title={title}
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[length:var(--fs-xs)] transition-colors ${
        copied ? 'text-success-100' : 'text-text-400 hover:bg-bg-200 hover:text-text-100'
      } ${className}`}
    >
      {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
      <span>{copied ? copiedLabel : label}</span>
    </button>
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
  className = '',
}: {
  value: T
  options: Array<{ value: T; label: string; disabled?: boolean }>
  onChange: (next: T) => void
  label: string
  /** 放进窄容器（如面板标题行）时用 flex-nowrap 压住换行 */
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-bg-200/60 p-0.5 ${className}`}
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

/**
 * 数字输入：文本框 + inputMode=numeric。
 *
 * 不用 type="number"：原生上下箭头在小尺寸控件里很碍事，而且清空时浏览器给出空值、
 * 代码里再 `Number('')` 就变成 0，退格改数字时很难退回空。这里自己管中间态文本，
 * 允许清空，只在落进区间时实时提交；失焦/回车才钳到区间，上下箭头仍然可以微调。
 */
export function NumberField({
  value,
  min,
  max,
  label,
  onCommit,
  className = '',
}: {
  value: number
  min: number
  max: number
  label: string
  onCommit: (next: number) => void
  className?: string
}) {
  const [text, setText] = useState(String(value))
  const [focused, setFocused] = useState(false)
  const [mirrored, setMirrored] = useState(value)

  // 外部改值（拖动滑块、切换场景）时同步；正在输入时不打断光标。
  // 用渲染期对齐而不是 effect：既不受 lint 的 set-state-in-effect 限制，也不会多渲染一轮。
  if (!focused && mirrored !== value) {
    setMirrored(value)
    setText(String(value))
  }

  const clamp = (input: number) => Math.min(max, Math.max(min, input))

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
    setText(digits)
    const parsed = Number.parseInt(digits, 10)
    // 只在区间内实时生效：输入 "1" 想到 16 时不该被钳到下限
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max && parsed !== value) onCommit(parsed)
  }

  const handleBlur = () => {
    setFocused(false)
    const parsed = Number.parseInt(text, 10)
    if (!Number.isFinite(parsed)) {
      setText(String(value))
      return
    }
    const next = clamp(parsed)
    setText(String(next))
    if (next !== value) onCommit(next)
  }

  const step = (delta: number) => {
    const parsed = Number.parseInt(text, 10)
    const next = clamp((Number.isFinite(parsed) ? parsed : value) + delta)
    setText(String(next))
    if (next !== value) onCommit(next)
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      value={text}
      aria-label={label}
      data-number-field
      onChange={event => handleChange(event.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
      onKeyDown={event => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault()
          step(event.key === 'ArrowUp' ? 1 : -1)
        } else if (event.key === 'Enter') {
          handleBlur()
        }
      }}
      className={`${toolInputClass} text-center tabular-nums ${className}`}
    />
  )
}

export const toolInputClass =
  'h-8 rounded-md border border-border-200/70 bg-bg-000 px-2 text-[length:var(--fs-sm)] text-text-100 outline-none focus:border-accent-main-100'
export const toolTextareaClass =
  'w-full resize-y rounded-lg border border-border-200/70 bg-bg-000 p-3 font-mono text-[length:var(--fs-xs)] leading-relaxed text-text-100 outline-none focus:border-accent-main-100'
export const toolSelectClass =
  'h-8 rounded-md border border-border-200/70 bg-bg-000 px-2 text-[length:var(--fs-sm)] text-text-100 outline-none focus:border-accent-main-100'
