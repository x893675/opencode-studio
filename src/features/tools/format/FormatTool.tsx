import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui'
import { CheckIcon, DownloadIcon, TrashIcon } from '../../../components/Icons'
import { saveData } from '../../../utils/downloadUtils'
import { CopyAction, Segmented, Toggle, toolSelectClass } from '../shared/ToolControls'
import { ToolFill } from '../shared/ToolLayout'
import { readToolDraft, writeToolDraft } from '../toolPageStore'
import { DATA_FORMATS, detectFormat, type DataFormat } from './lib/detect'
import { convertData, DataFormatError, parseData, type ConvertOptions } from './lib/convert'

const MAX_INPUT_BYTES = 2 * 1024 * 1024
const MAX_RENDER_CHARS = 200 * 1024
const VALIDATE_DEBOUNCE_MS = 400

const SAMPLE = JSON.stringify(
  {
    service: 'opencode-studio',
    version: 3,
    features: ['chat', 'tools'],
    limits: { maxTabs: 24, timeoutSeconds: 30 },
  },
  null,
  2,
)

interface FormatDraft {
  input: string
  source: DataFormat | 'auto'
  target: DataFormat
  indent: number
  sortKeys: boolean
  minify: boolean
}

const DEFAULT_DRAFT: FormatDraft = {
  input: '',
  source: 'auto',
  target: 'json',
  indent: 2,
  sortKeys: false,
  minify: false,
}

type Status = { kind: 'idle' } | { kind: 'ok'; notes: string[] } | { kind: 'error'; error: DataFormatError }

function formatKey(format: DataFormat): string {
  return `format.formats.${format}`
}

const editorTextareaClass =
  'min-h-0 w-full flex-1 resize-none bg-transparent p-3 font-mono text-[length:var(--fs-xs)] leading-relaxed text-text-100 outline-none placeholder:text-text-500'

export function FormatTool() {
  const { t } = useTranslation('tools')
  const [draft, setDraft] = useState<FormatDraft>(() => ({
    ...DEFAULT_DRAFT,
    ...readToolDraft<Partial<FormatDraft>>('format:draft'),
  }))
  const [debounced, setDebounced] = useState<{ signature: string; status: Status }>({
    signature: '',
    status: { kind: 'idle' },
  })
  const [output, setOutput] = useState('')
  const [outputNotes, setOutputNotes] = useState<string[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const detected = useMemo(() => detectFormat(draft.input), [draft.input])
  const sourceFormat = draft.source === 'auto' ? detected : draft.source
  const tooLarge = draft.input.length > MAX_INPUT_BYTES

  const patch = useCallback((next: Partial<FormatDraft>) => {
    setDraft(previous => {
      const merged = { ...previous, ...next }
      writeToolDraft('format:draft', merged)
      return merged
    })
  }, [])

  const signature = `${sourceFormat}\u0000${draft.input}`
  // 状态由输入直接决定，只有防抖校验的结果进 state：effect 里不写 state，避免级联渲染
  const status: Status = !draft.input.trim()
    ? { kind: 'idle' }
    : tooLarge
      ? { kind: 'error', error: new DataFormatError(sourceFormat, t('format.error.tooLarge')) }
      : debounced.signature === signature
        ? debounced.status
        : { kind: 'idle' }

  // 输入变化后自动校验（防抖），不自动改写输入框
  useEffect(() => {
    if (!draft.input.trim() || tooLarge) return
    const timer = setTimeout(() => {
      try {
        const { notes } = parseData(sourceFormat, draft.input)
        setDebounced({ signature, status: { kind: 'ok', notes } })
      } catch (error) {
        setDebounced({ signature, status: { kind: 'error', error: toFormatError(error, sourceFormat) } })
      }
    }, VALIDATE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [draft.input, sourceFormat, signature, tooLarge])

  const runConvert = useCallback(() => {
    if (!draft.input.trim()) {
      setOutput('')
      return
    }
    if (tooLarge) {
      setDebounced({
        signature,
        status: { kind: 'error', error: new DataFormatError(sourceFormat, t('format.error.tooLarge')) },
      })
      return
    }
    const options: ConvertOptions = {
      indent: draft.indent,
      sortKeys: draft.sortKeys,
      minify: draft.minify,
    }
    try {
      const result = convertData(sourceFormat, draft.target, draft.input, options)
      setOutput(result.text)
      setOutputNotes(result.notes)
      setDebounced({ signature, status: { kind: 'ok', notes: result.notes } })
    } catch (error) {
      const formatError = toFormatError(error, draft.target)
      setOutput('')
      setOutputNotes([])
      setDebounced({ signature, status: { kind: 'error', error: formatError } })
    }
  }, [draft, sourceFormat, signature, tooLarge, t])

  /** 只校验，不覆盖结果区（避免用户误以为已经转换过） */
  const runValidate = useCallback(() => {
    if (!draft.input.trim()) return
    try {
      const { notes } = parseData(sourceFormat, draft.input)
      setDebounced({ signature, status: { kind: 'ok', notes } })
    } catch (error) {
      setDebounced({ signature, status: { kind: 'error', error: toFormatError(error, sourceFormat) } })
    }
  }, [draft.input, sourceFormat, signature])

  const clear = useCallback(() => {
    patch({ input: '' })
    setOutput('')
    setOutputNotes([])
  }, [patch])

  const focusLine = useCallback(
    (line?: number) => {
      const textarea = inputRef.current
      if (!textarea || !line) return
      const lines = draft.input.split('\n')
      const clampLine = Math.max(0, Math.min(lines.length - 1, line - 1))
      const start = lines.slice(0, clampLine).reduce((sum, item) => sum + item.length + 1, 0)
      const end = start + lines[clampLine].length
      textarea.focus()
      textarea.setSelectionRange(start, end)
      const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight) || 20
      textarea.scrollTop = Math.max(0, clampLine * lineHeight - textarea.clientHeight / 3)
    },
    [draft.input],
  )

  const download = useCallback(() => {
    if (!output) return
    const extension = draft.target === 'json' ? 'json' : draft.target === 'yaml' ? 'yaml' : 'toml'
    saveData(new TextEncoder().encode(output), `formatted.${extension}`, 'text/plain;charset=utf-8')
  }, [draft.target, output])

  const renderedOutput = output.length > MAX_RENDER_CHARS ? `${output.slice(0, MAX_RENDER_CHARS)}\n…` : output
  const truncated = output.length > MAX_RENDER_CHARS
  const inputLines = draft.input ? draft.input.split('\n').length : 0
  const notes = [...new Set(outputNotes)]

  return (
    <ToolFill>
      <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-border-200/40 px-4 py-2">
        <select
          value={draft.source}
          aria-label={t('format.source')}
          onChange={event => patch({ source: event.target.value as FormatDraft['source'] })}
          className={toolSelectClass}
        >
          <option value="auto">{t('format.autoDetect')}</option>
          {DATA_FORMATS.map(format => (
            <option key={format} value={format}>
              {t(formatKey(format))}
            </option>
          ))}
        </select>
        <span className="text-[length:var(--fs-xxs)] text-text-500" data-detected-format>
          {t('format.detected', {
            format: draft.source === 'auto' ? t(formatKey(detected)) : t(formatKey(sourceFormat)),
          })}
        </span>

        <span className="text-text-500">→</span>
        <select
          value={draft.target}
          aria-label={t('format.target')}
          onChange={event => patch({ target: event.target.value as DataFormat })}
          className={toolSelectClass}
        >
          {DATA_FORMATS.map(format => (
            <option key={format} value={format}>
              {t(formatKey(format))}
            </option>
          ))}
        </select>

        <span aria-hidden="true" className="mx-1 h-4 w-px bg-border-200/60" />

        <Segmented
          label={t('format.indent')}
          value={String(draft.indent)}
          onChange={next => patch({ indent: Number(next) })}
          options={[
            { value: '2', label: t('format.indentSize', { size: 2 }) },
            { value: '4', label: t('format.indentSize', { size: 4 }) },
          ]}
        />
        <Toggle checked={draft.sortKeys} onChange={next => patch({ sortKeys: next })} label={t('format.sortKeys')} />
        <Toggle
          checked={draft.minify}
          onChange={next => patch({ minify: next })}
          label={t('format.minify')}
          disabled={draft.target !== 'json'}
        />

        <div className="flex-1" />

        <Button size="sm" onClick={runConvert}>
          {t('format.convert')}
        </Button>
        <Button variant="secondary" size="sm" onClick={runValidate}>
          {t('format.validate')}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => patch({ input: SAMPLE })}>
          {t('format.sample')}
        </Button>
        <Button variant="ghost" size="sm" onClick={clear}>
          <TrashIcon size={13} />
          {t('common.clear')}
        </Button>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 overflow-y-auto px-4 py-3 @min-[680px]:grid-cols-2 @min-[680px]:grid-rows-1">
        <section className="flex min-h-[140px] min-w-0 flex-col overflow-hidden rounded-xl border border-border-200/50 bg-bg-000/70 focus-within:border-accent-main-100/50">
          <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border-200/40 pl-3 pr-1.5">
            <span className="text-[length:var(--fs-xs)] text-text-300">{t('format.input')}</span>
            <span className="truncate font-mono text-[length:var(--fs-xxs)] text-text-500">
              {t(formatKey(sourceFormat))}
              {inputLines > 0 && ` · ${t('format.stats.lines', { value: inputLines })}`}
            </span>
          </div>
          <textarea
            ref={inputRef}
            value={draft.input}
            spellCheck={false}
            aria-label={t('format.input')}
            placeholder={t('format.inputPlaceholder')}
            onChange={event => patch({ input: event.target.value })}
            className={editorTextareaClass}
          />
        </section>

        <section className="relative flex min-h-[140px] min-w-0 flex-col overflow-hidden rounded-xl border border-border-200/50 bg-bg-000/70">
          <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border-200/40 pl-3 pr-1">
            <span className="text-[length:var(--fs-xs)] text-text-300">{t('format.output')}</span>
            <span className="truncate font-mono text-[length:var(--fs-xxs)] text-text-500">
              {t(formatKey(draft.target))}
            </span>
            <div className="flex-1" />
            {output && (
              <>
                <CopyAction text={output} label={t('common.copy')} copiedLabel={t('common.copied')} />
                <button
                  type="button"
                  onClick={download}
                  aria-label={t('common.download')}
                  title={t('common.download')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-400 transition-colors hover:bg-bg-200 hover:text-text-100"
                >
                  <DownloadIcon size={13} />
                </button>
              </>
            )}
          </div>
          <textarea
            readOnly
            value={renderedOutput}
            spellCheck={false}
            aria-label={t('format.output')}
            className={`${editorTextareaClass} bg-bg-200/20`}
          />
          {!output && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 top-8 flex items-center justify-center">
              <span className="text-[length:var(--fs-xs)] text-text-500">{t('format.outputPlaceholder')}</span>
            </div>
          )}
        </section>
      </div>

      <div className="shrink-0 border-t border-border-200/40 bg-bg-100/85 px-4 py-1.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusLine status={status} onFocusLine={focusLine} />
          <div className="flex-1" />
          <span className="font-mono text-[length:var(--fs-xxs)] text-text-500">
            {t('format.stats.input', { lines: inputLines, chars: draft.input.length })}
          </span>
        </div>
        {notes.length > 0 && (
          <ul className="mt-1 space-y-0.5">
            {notes.map(note => (
              <li key={note} className="text-[length:var(--fs-xs)] text-warning-100">
                {t(note)}
              </li>
            ))}
          </ul>
        )}
        {truncated && <p className="mt-1 text-[length:var(--fs-xs)] text-warning-100">{t('format.truncated')}</p>}
      </div>
    </ToolFill>
  )
}

function StatusLine({ status, onFocusLine }: { status: Status; onFocusLine: (line?: number) => void }) {
  const { t } = useTranslation('tools')
  if (status.kind === 'idle') {
    return <span data-format-status className="text-[length:var(--fs-xs)] text-text-500" />
  }
  if (status.kind === 'ok') {
    return (
      <span data-format-status className="inline-flex items-center gap-1 text-[length:var(--fs-xs)] text-success-100">
        <CheckIcon size={12} />
        {t('format.status.valid')}
      </span>
    )
  }

  const { error } = status
  const position =
    error.line !== undefined ? t('format.status.position', { line: error.line, column: error.column ?? 1 }) : ''
  return (
    <div
      data-format-status
      className="flex min-w-0 flex-wrap items-center gap-2 text-[length:var(--fs-xs)] text-danger-100"
    >
      <span className="truncate font-mono">{error.message}</span>
      {position && <span className="text-text-400">{position}</span>}
      {error.line !== undefined && (
        <button
          type="button"
          onClick={() => onFocusLine(error.line)}
          className="rounded px-1.5 py-0.5 text-accent-main-100 hover:bg-bg-200"
        >
          {t('format.locate')}
        </button>
      )}
    </div>
  )
}

function toFormatError(error: unknown, format: DataFormat): DataFormatError {
  if (error instanceof DataFormatError) return error
  return new DataFormatError(format, error instanceof Error ? error.message : String(error))
}
