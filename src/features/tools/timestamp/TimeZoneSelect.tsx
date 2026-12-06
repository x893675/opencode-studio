import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckIcon, ChevronDownIcon, SearchIcon } from '../../../components/Icons'
import { DropdownMenu } from '../../../components/ui'
import { getTimeZoneOffsetMs } from './lib/timezone'

/** 列表上限：400 多个 IANA 时区一次全画既慢也没意义，靠搜索收敛 */
const MAX_VISIBLE = 80

function offsetLabel(timeZone: string, epochMs: number): string {
  let offset: number
  try {
    offset = getTimeZoneOffsetMs(epochMs, timeZone)
  } catch {
    // 无效时区（例如旧草稿里留下的）只影响这一行的偏移，不能让选择器整个崩掉
    return ''
  }
  const sign = offset < 0 ? '-' : '+'
  const abs = Math.abs(offset)
  const hours = String(Math.floor(abs / 3_600_000)).padStart(2, '0')
  const minutes = String(Math.floor((abs % 3_600_000) / 60_000)).padStart(2, '0')
  return `UTC${sign}${hours}:${minutes}`
}

/**
 * 时区选择。
 *
 * 原生 select 在 400 多个时区上只能靠首字母翻滚，键盘和搜索都不可用；这里换成
 * 带搜索的 combobox：触发器沿用页面的输入框样式，菜单用项目统一的 DropdownMenu，
 * 每行带上当前偏移，方便确认是不是想选的那个。
 */
export function TimeZoneSelect({
  value,
  zones,
  onChange,
  label,
}: {
  value: string
  zones: string[]
  onChange: (zone: string) => void
  label: string
}) {
  const { t } = useTranslation('tools')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const baseId = useId()
  const listId = `${baseId}-list`
  const optionId = (index: number) => `${baseId}-opt-${index}`

  // 偏移只在打开菜单时取一次：会话内跨过夏令时切换本来也要重开菜单才会变
  const [now, setNow] = useState(() => Date.now())

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase().replace(/_/g, ' ')
    if (!keyword) {
      const all = zones.includes(value) ? zones : [value, ...zones]
      // 当前时区置顶，其余保持字母序
      return [...all].sort((a, b) => (a === value ? -1 : b === value ? 1 : 0))
    }
    return zones.filter(zone => zone.toLowerCase().replace(/_/g, ' ').includes(keyword))
  }, [query, zones, value])

  const visible = useMemo(() => filtered.slice(0, MAX_VISIBLE), [filtered])
  const offsets = useMemo(() => new Map(visible.map(zone => [zone, offsetLabel(zone, now)])), [visible, now])

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
  }, [])

  const openMenu = useCallback(() => {
    setNow(Date.now())
    setQuery('')
    setActive(0)
    setOpen(true)
  }, [])

  const select = useCallback(
    (zone: string) => {
      onChange(zone)
      close()
      triggerRef.current?.focus()
    },
    [close, onChange],
  )

  // 点菜单外关闭（菜单是 portal，不能靠 DOM 冒泡判断）
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      close()
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open, close])

  // 打开后把焦点放进搜索框。菜单晚一帧挂载（DropdownMenu 的延迟渲染），
  // ref 回调负责首次挂载，这个 effect 兜住「关闭动画未结束就重新打开」的情况。
  useEffect(() => {
    if (open) searchRef.current?.focus()
  }, [open])

  const setSearchRef = useCallback((el: HTMLInputElement | null) => {
    searchRef.current = el
    if (el) el.focus()
  }, [])

  // 键盘移动后把高亮行滚进可视区
  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive(index => Math.min(visible.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(index => Math.max(0, index - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const zone = visible[active]
      if (zone) select(zone)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
      triggerRef.current?.focus()
    } else if (event.key === 'Tab') {
      close()
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-timezone-trigger
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            openMenu()
          } else if (event.key === 'Escape') {
            close()
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        className="flex h-7 max-w-[16rem] items-center gap-1.5 rounded-md border border-border-200/70 bg-bg-000 px-2 outline-none transition-colors hover:border-border-300 focus-visible:border-accent-main-100"
      >
        <span className="truncate font-mono text-[length:var(--fs-xs)]">{value}</span>
        <span className="shrink-0 font-mono text-[length:var(--fs-xxs)] text-text-500">{offsetLabel(value, now)}</span>
        <ChevronDownIcon
          size={12}
          className={`shrink-0 text-text-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <DropdownMenu
        triggerRef={triggerRef}
        isOpen={open}
        position="bottom"
        align="left"
        width={340}
        maxWidth="min(380px, 90vw)"
        mobileFullWidth
      >
        <div ref={menuRef} className="flex max-h-[min(24rem,60vh)] flex-col">
          <div className="flex items-center gap-1.5 border-b border-border-200/40 px-2 py-1.5">
            <SearchIcon size={12} className="shrink-0 text-text-500" />
            <input
              ref={setSearchRef}
              data-timezone-search
              value={query}
              onChange={event => {
                setQuery(event.target.value)
                setActive(0)
              }}
              onKeyDown={handleKeyDown}
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-activedescendant={visible.length > 0 ? optionId(active) : undefined}
              aria-label={t('timestamp.searchZone')}
              placeholder={t('timestamp.searchZone')}
              autoComplete="off"
              spellCheck={false}
              className="h-6 min-w-0 flex-1 bg-transparent text-[length:var(--fs-xs)] text-text-100 outline-none placeholder:text-text-500"
            />
          </div>

          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            className="min-h-0 flex-1 overflow-y-auto py-0.5"
          >
            {visible.map((zone, index) => {
              const selected = zone === value
              return (
                <button
                  key={zone}
                  id={optionId(index)}
                  data-index={index}
                  data-timezone-option={zone}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => select(zone)}
                  className={`flex h-7 w-full items-center gap-2 rounded-md px-2 text-left transition-colors ${
                    index === active ? 'bg-bg-200' : 'hover:bg-bg-200'
                  } ${selected ? 'text-text-100' : 'text-text-200'}`}
                >
                  <span className="min-w-0 flex-1 truncate font-mono text-[length:var(--fs-xs)]">{zone}</span>
                  <span className="shrink-0 font-mono text-[length:var(--fs-xxs)] text-text-500">
                    {offsets.get(zone)}
                  </span>
                  <span className="flex w-3 shrink-0 justify-center text-accent-main-100">
                    {selected && <CheckIcon size={11} />}
                  </span>
                </button>
              )
            })}
            {visible.length === 0 && (
              <p className="px-2 py-3 text-[length:var(--fs-xs)] text-text-500">{t('timestamp.zoneEmpty')}</p>
            )}
          </div>

          {filtered.length > visible.length && (
            <p className="border-t border-border-200/40 px-2 py-1.5 text-[length:var(--fs-xxs)] text-text-500">
              {t('timestamp.zoneTruncated', { shown: visible.length, total: filtered.length })}
            </p>
          )}
        </div>
      </DropdownMenu>
    </>
  )
}
