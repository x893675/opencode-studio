import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui'
import { ClockIcon, RetryIcon } from '../../../components/Icons'
import { CopyAction, Segmented, Toggle, toolInputClass, toolSelectClass } from '../shared/ToolControls'
import { ResultWell, ToolScroll } from '../shared/ToolLayout'
import { readToolDraft, writeToolDraft } from '../toolPageStore'
import { parseTimestamp, TimestampError, type EpochUnit } from './lib/parse'
import { buildTimestampOutputs } from './lib/format'
import { browserTimeZone, listTimeZones } from './lib/timezone'

type UnitOption = 'auto' | EpochUnit

interface TimestampDraft {
  input: string
  timeZone: string
  unit: UnitOption
}

function createDefaultDraft(): TimestampDraft {
  return { input: String(Date.now()), timeZone: browserTimeZone(), unit: 'auto' }
}

export function TimestampTool() {
  const { t, i18n } = useTranslation('tools')
  const [draft, setDraft] = useState<TimestampDraft>(() => ({
    ...createDefaultDraft(),
    ...readToolDraft<Partial<TimestampDraft>>('timestamp:draft'),
  }))
  const [live, setLive] = useState(false)
  const [nowTick, setNowTick] = useState(() => Date.now())

  const timeZones = useMemo(() => listTimeZones(), [])

  const patch = useCallback((next: Partial<TimestampDraft>) => {
    setDraft(previous => {
      const merged = { ...previous, ...next }
      writeToolDraft('timestamp:draft', merged)
      return merged
    })
  }, [])

  useEffect(() => {
    if (!live) return
    const timer = setInterval(() => {
      const now = Date.now()
      setNowTick(now)
      setDraft(previous => {
        const merged = { ...previous, input: String(now) }
        writeToolDraft('timestamp:draft', merged)
        return merged
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [live])

  const parsed = useMemo(() => {
    try {
      const instant = parseTimestamp(draft.input, {
        timeZone: draft.timeZone,
        unit: draft.unit === 'auto' ? undefined : draft.unit,
      })
      return { instant, error: null as TimestampError | null }
    } catch (error) {
      if (error instanceof TimestampError) return { instant: null, error }
      return {
        instant: null,
        error: new TimestampError(
          'timestamp.error.unrecognized',
          error instanceof Error ? error.message : String(error),
        ),
      }
    }
  }, [draft.input, draft.timeZone, draft.unit])

  const outputs = useMemo(
    () =>
      parsed.instant
        ? buildTimestampOutputs(parsed.instant, draft.timeZone, {
            now: nowTick,
            locale: i18n.language || 'zh-CN',
          })
        : [],
    [parsed.instant, draft.timeZone, nowTick, i18n.language],
  )

  const allText = outputs.map(line => `${t(line.labelKey)}\t${line.value}`).join('\n')

  return (
    <ToolScroll>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={draft.input}
            spellCheck={false}
            aria-label={t('timestamp.input')}
            placeholder={t('timestamp.inputPlaceholder')}
            onChange={event => patch({ input: event.target.value })}
            className={`${toolInputClass} h-10 min-w-[16rem] flex-1 font-mono text-[length:var(--fs-base)]`}
          />
          <Button
            variant="secondary"
            onClick={() => {
              const now = Date.now()
              setNowTick(now)
              patch({ input: String(now) })
            }}
          >
            <ClockIcon size={13} />
            {t('timestamp.now')}
          </Button>
          <Toggle checked={live} onChange={setLive} label={t('timestamp.live')} />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[length:var(--fs-xs)] text-text-400" title={t('timestamp.unitHint')}>
              {t('timestamp.unit')}
            </span>
            <Segmented
              label={t('timestamp.unit')}
              value={draft.unit}
              onChange={next => patch({ unit: next })}
              options={[
                { value: 'auto', label: t('timestamp.unitAuto') },
                { value: 's', label: 's' },
                { value: 'ms', label: 'ms' },
                { value: 'us', label: 'µs' },
                { value: 'ns', label: 'ns' },
              ]}
            />
            {parsed.instant?.unit && (
              <span className="text-[length:var(--fs-xs)] text-text-500" data-detected-unit>
                {t('timestamp.detectedUnit', { unit: parsed.instant.unit })}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[length:var(--fs-xs)] text-text-400">{t('timestamp.timeZone')}</span>
            <select
              value={draft.timeZone}
              aria-label={t('timestamp.timeZone')}
              onChange={event => patch({ timeZone: event.target.value })}
              className={`${toolSelectClass} max-w-[18rem]`}
            >
              {timeZones.map(zone => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </div>
        </div>

        {parsed.error && (
          <p data-timestamp-error className="text-[length:var(--fs-xs)] text-danger-100">
            {t(parsed.error.key)}
            {parsed.error.detail ? ` · ${parsed.error.detail}` : ''}
          </p>
        )}
        {parsed.instant?.gap && <p className="text-[length:var(--fs-xs)] text-warning-100">{t('timestamp.gap')}</p>}
        {parsed.instant?.ambiguous && (
          <p className="text-[length:var(--fs-xs)] text-warning-100">{t('timestamp.ambiguous')}</p>
        )}
        {parsed.instant?.truncated && (
          <p className="text-[length:var(--fs-xs)] text-warning-100">{t('timestamp.truncated')}</p>
        )}

        {outputs.length > 0 && (
          <ResultWell
            title={t('timestamp.section.output')}
            actions={<CopyAction text={allText} label={t('timestamp.copyAll')} copiedLabel={t('common.copied')} />}
            bodyClassName="p-1.5"
          >
            <div className="grid gap-0.5 @min-[520px]:grid-cols-2">
              {outputs.map(line => (
                <div
                  key={line.id}
                  className="group flex min-w-0 items-start gap-2 rounded-lg px-2.5 py-2 hover:bg-bg-200/40"
                  data-timestamp-row={line.id}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[length:var(--fs-xxs)] text-text-400">{t(line.labelKey)}</div>
                    <code className="mt-0.5 block break-all font-mono text-[length:var(--fs-sm)] leading-relaxed text-text-100">
                      {line.value}
                    </code>
                  </div>
                  <CopyAction
                    text={line.value}
                    label={t('common.copy')}
                    copiedLabel={t('common.copied')}
                    className="shrink-0"
                  />
                </div>
              ))}
            </div>
          </ResultWell>
        )}

        <p className="flex items-center gap-1 text-[length:var(--fs-xxs)] text-text-500">
          <RetryIcon size={11} />
          {t('timestamp.referenceHint')}
        </p>
      </div>
    </ToolScroll>
  )
}
