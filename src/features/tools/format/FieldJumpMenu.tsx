import fuzzysort from 'fuzzysort'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDownIcon, SearchIcon } from '../../../components/Icons'
import { DropdownMenu } from '../../../components/ui'
import { buildFieldIndex, emptyFieldIndex, type FieldEntry, type FieldIndex } from './lib/fields'

/** 搜索结果上限：留着键盘能走完的量级，再多就得靠输入收敛 */
const MAX_RESULTS = 200

/**
 * 字段跳转。
 *
 * ⌘F 的搜索面板是全文匹配；这里按**路径**找，`limits.maxTabs` 这种嵌套键不会因为
 * 搜索词跨了层级就找不到，选中后直接把键选中并滚到可视区（落在折叠区间里会自动展开）。
 */
export function FieldJumpMenu({
  text,
  format,
  onJump,
}: {
  text: string
  /** null = 当前源格式没有字段概念（YAML / TOML） */
  format: 'json' | 'jsonc' | null
  onJump: (entry: FieldEntry) => void
}) {
  const { t } = useTranslation('tools')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [index, setIndex] = useState<FieldIndex>(emptyFieldIndex)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const baseId = useId()
  const listId = `${baseId}-list`
  const optionId = (position: number) => `${baseId}-opt-${position}`

  const disabled = format === null

  const results = useMemo(() => {
    const keyword = query.trim()
    if (!keyword) return index.fields.slice(0, MAX_RESULTS)
    return fuzzysort.go(keyword, index.fields, { key: 'path', limit: MAX_RESULTS }).map(result => result.obj)
  }, [index, query])

  const visible = results.slice(0, MAX_RESULTS)

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
  }, [])

  const openMenu = useCallback(() => {
    if (!format) return
    // 索引只在打开时建一次：几万个字段的树要几十毫秒，不能塞进按键路径
    setIndex(buildFieldIndex(text, format))
    setQuery('')
    setActive(0)
    setOpen(true)
  }, [format, text])

  const select = useCallback(
    (entry: FieldEntry) => {
      onJump(entry)
      close()
      triggerRef.current?.focus()
    },
    [close, onJump],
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

  useEffect(() => {
    if (open) searchRef.current?.focus()
  }, [open])

  const setSearchRef = useCallback((element: HTMLInputElement | null) => {
    searchRef.current = element
    if (element) element.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    const element = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    if (element && typeof element.scrollIntoView === 'function') element.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive(position => Math.min(visible.length - 1, position + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(position => Math.max(0, position - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const entry = visible[active]
      if (entry) select(entry)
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
        data-field-trigger
        disabled={disabled}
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
        aria-label={t('format.fieldsJump')}
        title={disabled ? t('format.fieldDisabled') : t('format.fieldsJump')}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-1.5 text-[length:var(--fs-xs)] text-text-400 transition-colors hover:bg-bg-200 hover:text-text-100 disabled:cursor-not-allowed disabled:text-text-500 disabled:hover:bg-transparent"
      >
        <SearchIcon size={12} />
        <span className="@max-[420px]:hidden">{t('format.fields')}</span>
        <ChevronDownIcon size={12} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      <DropdownMenu
        triggerRef={triggerRef}
        isOpen={open}
        position="bottom"
        align="right"
        width={360}
        maxWidth="min(420px, 90vw)"
        mobileFullWidth
      >
        <div ref={menuRef} className="flex max-h-[min(24rem,60vh)] flex-col">
          <div className="flex items-center gap-1.5 border-b border-border-200/40 px-2 py-1.5">
            <SearchIcon size={12} className="shrink-0 text-text-500" />
            <input
              ref={setSearchRef}
              data-field-search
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
              aria-label={t('format.searchField')}
              placeholder={t('format.searchField')}
              autoComplete="off"
              spellCheck={false}
              className="h-6 min-w-0 flex-1 bg-transparent text-[length:var(--fs-xs)] text-text-100 outline-none placeholder:text-text-500"
            />
            <span className="shrink-0 font-mono text-[length:var(--fs-xxs)] text-text-500">{index.total}</span>
          </div>

          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={t('format.fields')}
            className="min-h-0 flex-1 overflow-y-auto py-0.5"
          >
            {visible.map((entry, position) => (
              <button
                key={`${entry.from}:${entry.path}`}
                id={optionId(position)}
                data-index={position}
                data-field-option={entry.path}
                type="button"
                role="option"
                aria-selected={position === active}
                tabIndex={-1}
                onMouseEnter={() => setActive(position)}
                onClick={() => select(entry)}
                className={`flex h-7 w-full items-center gap-2 rounded-md px-2 text-left transition-colors ${
                  position === active ? 'bg-bg-200' : 'hover:bg-bg-200'
                }`}
              >
                <span className="min-w-0 flex-1 truncate font-mono text-[length:var(--fs-xs)] text-text-200">
                  {entry.path}
                </span>
                <span className="shrink-0 font-mono text-[length:var(--fs-xxs)] text-text-500">
                  {t('format.fieldLine', { line: entry.line })}
                </span>
              </button>
            ))}

            {visible.length === 0 && (
              <p className="px-2 py-3 text-[length:var(--fs-xs)] text-text-500">
                {index.total === 0 ? t('format.fieldEmpty') : t('format.fieldNoMatch')}
              </p>
            )}
          </div>

          {index.truncated && index.fields.length > 0 && (
            <p className="border-t border-border-200/40 px-2 py-1.5 text-[length:var(--fs-xxs)] text-text-500">
              {t('format.fieldTruncated', { shown: index.fields.length, total: index.total })}
            </p>
          )}
        </div>
      </DropdownMenu>
    </>
  )
}
