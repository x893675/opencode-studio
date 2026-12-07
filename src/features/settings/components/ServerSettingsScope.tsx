import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useServerStore } from '../../../hooks/useServerStore'
import { CheckIcon, ChevronDownIcon } from '../../../components/Icons'
import { DropdownMenu } from '../../../components/ui'

/** 服务级设置显式跟随 active server；切换时重挂载，清理旧服务的表单和对话框。 */
export function ServerSettingsScope({ children }: { children: (serverId: string) => ReactNode }) {
  const { t } = useTranslation('settings')
  const { servers, activeServer, setActiveServer } = useServerStore()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const labelId = useId()
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node) || triggerRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  return (
    <>
      <div className="mb-5 flex flex-col gap-2 rounded-lg border border-border-200 bg-bg-200/40 p-3">
        <div className="flex flex-wrap items-center gap-3 text-[length:var(--fs-sm)] font-medium text-text-100">
          <span id={labelId}>{t('serverScope.label')}</span>
          <button
            ref={triggerRef}
            type="button"
            aria-labelledby={labelId}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            disabled={!activeServer}
            onClick={() => setOpen(value => !value)}
            onKeyDown={event => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                setOpen(true)
              }
            }}
            className="flex min-w-0 max-w-full flex-1 items-center gap-2 rounded-md border border-border-200 bg-bg-100 px-2 py-1.5 text-left text-text-100 outline-none hover:bg-bg-200 focus-visible:ring-1 focus-visible:ring-accent-main-100"
          >
            <span className="min-w-0 flex-1 truncate">{activeServer?.name ?? t('serverScope.noServer')}</span>
            <ChevronDownIcon size={14} className="shrink-0 text-text-400" />
          </button>
        </div>
        <DropdownMenu triggerRef={triggerRef} isOpen={open} zIndex={1100} mobileFullWidth exitDuration={0}>
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-labelledby={labelId}
            className="max-h-72 overflow-y-auto p-1"
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                setOpen(false)
                triggerRef.current?.focus()
              }
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
                event.preventDefault()
                const items = Array.from(
                  menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
                )
                const index = items.indexOf(document.activeElement as HTMLButtonElement)
                const next =
                  event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? items.length - 1
                      : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                items[next]?.focus()
              }
            }}
          >
            {servers.map(server => (
              <button
                key={server.id}
                type="button"
                role="menuitemradio"
                aria-checked={server.id === activeServer?.id}
                onClick={() => {
                  setActiveServer(server.id)
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-bg-200 focus-visible:bg-bg-200 focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[length:var(--fs-sm)] text-text-100">{server.name}</span>
                  <span className="block truncate font-mono text-[length:var(--fs-xs)] text-text-400">
                    {server.url}
                  </span>
                </span>
                {server.id === activeServer?.id && <CheckIcon size={14} className="shrink-0 text-accent-main-100" />}
              </button>
            ))}
          </div>
        </DropdownMenu>
        {activeServer && (
          <p className="break-all font-mono text-[length:var(--fs-xs)] text-text-300">{activeServer.url}</p>
        )}
        <p className="text-[length:var(--fs-xs)] leading-relaxed text-text-400">{t('serverScope.description')}</p>
      </div>
      {activeServer && <Fragment key={activeServer.id}>{children(activeServer.id)}</Fragment>}
    </>
  )
}
