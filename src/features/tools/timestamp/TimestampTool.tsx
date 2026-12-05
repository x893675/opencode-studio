import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui'
import { ClockIcon, RetryIcon } from '../../../components/Icons'
import {
  CopyAction,
  Field,
  Segmented,
  Toggle,
  ToolSection,
  toolInputClass,
  toolSelectClass,
} from '../shared/ToolControls'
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
    <div className="space-y-3">
      <ToolSection title={t('timestamp.section.input')} description={t('timestamp.description')}>
        <Field label={t('timestamp.input')}>
          <input
            type="text"
            value={draft.input}
            spellCheck={false}
            aria-label={t('timestamp.input')}
            placeholder={t('timestamp.inputPlaceholder')}
            onChange={event => patch({ input: event.target.value })}
            className={`${toolInputClass} w-full min-w-[16rem] flex-1 font-mono`}
          />
          <Button
            variant="secondary"
            size="sm"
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
        </Field>

        <Field label={t('timestamp.unit')} hint={t('timestamp.unitHint')}>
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
        </Field>

        <Field label={t('timestamp.timeZone')}>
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
        </Field>

        {parsed.error && (
          <p data-timestamp-error className="mt-2 text-[length:var(--fs-xs)] text-danger-100">
            {t(parsed.error.key)}
            {parsed.error.detail ? ` · ${parsed.error.detail}` : ''}
          </p>
        )}

        {parsed.instant?.gap && (
          <p className="mt-2 text-[length:var(--fs-xs)] text-warning-100">{t('timestamp.gap')}</p>
        )}
        {parsed.instant?.ambiguous && (
          <p className="mt-2 text-[length:var(--fs-xs)] text-warning-100">{t('timestamp.ambiguous')}</p>
        )}
        {parsed.instant?.truncated && (
          <p className="mt-2 text-[length:var(--fs-xs)] text-warning-100">{t('timestamp.truncated')}</p>
        )}
      </ToolSection>

      {outputs.length > 0 && (
        <ToolSection
          title={t('timestamp.section.output')}
          actions={<CopyAction text={allText} label={t('timestamp.copyAll')} copiedLabel={t('common.copied')} />}
        >
          <div className="divide-y divide-border-200/40">
            {outputs.map(line => (
              <div key={line.id} className="flex items-center gap-3 py-1.5" data-timestamp-row={line.id}>
                <span className="w-32 shrink-0 text-[length:var(--fs-xs)] text-text-400">{t(line.labelKey)}</span>
                <code className="min-w-0 flex-1 break-all font-mono text-[length:var(--fs-sm)] text-text-100">
                  {line.value}
                </code>
                <CopyAction text={line.value} label={t('common.copy')} copiedLabel={t('common.copied')} />
              </div>
            ))}
          </div>
        </ToolSection>
      )}

      <p className="flex items-center gap-1 text-[length:var(--fs-xs)] text-text-500">
        <RetryIcon size={11} />
        {t('timestamp.referenceHint')}
      </p>
    </div>
  )
}
