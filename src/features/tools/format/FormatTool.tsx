import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CodePreview } from '../../../components/CodePreview'
import { Button } from '../../../components/ui'
import { CheckIcon, DownloadIcon, TrashIcon } from '../../../components/Icons'
import { MAX_HIGHLIGHT_CHARS } from '../../../hooks/useSyntaxHighlight'
import { saveData } from '../../../utils/downloadUtils'
import { CopyAction, Segmented, Toggle } from '../shared/ToolControls'
import { ToolFill } from '../shared/ToolLayout'
import { readToolDraft, writeToolDraft } from '../toolPageStore'
import { FieldJumpMenu } from './FieldJumpMenu'
import { DATA_FORMATS, detectFormat, type DataFormat } from './lib/detect'
import { convertData, DataFormatError, parseData, type ConvertOptions } from './lib/convert'
import { jsonFolding } from './lib/folding'
import { escapeJsonString, unescapeJsonString } from './lib/stringEscape'

const MAX_INPUT_BYTES = 2 * 1024 * 1024
/** 结果区截断：CM 能撑住，但复制/下载已经是完整内容，没必要把几 MB 全画出来 */
const MAX_RENDER_CHARS = 200 * 1024
const VALIDATE_DEBOUNCE_MS = 400

/** 折叠扩展引用必须稳定：变了 CodeMirrorReadonly 会重建编辑器 */
const FOLD_EXTENSIONS = jsonFolding()

/** 示例带注释：JSONC 是现在最常见的配置文件形态，顺手把注释保留路径演示出来 */
const SAMPLE = `{
  // 出现在所有请求头里的服务标识
  "service": "opencode-studio",
  "version": 3,
  "features": ["chat", "tools"], // 关掉后入口仍然可见
  "limits": { "maxTabs": 24, "timeoutSeconds": 30 }
}`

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

const LANGUAGE_BY_FORMAT: Record<DataFormat, string> = {
  json: 'json',
  jsonc: 'jsonc',
  yaml: 'yaml',
  toml: 'toml',
}

const EXTENSION_BY_FORMAT: Record<DataFormat, string> = {
  json: 'json',
  jsonc: 'jsonc',
  yaml: 'yaml',
  toml: 'toml',
}

function formatKey(format: DataFormat): string {
  return `format.formats.${format}`
}

/** 转义 / 还原的结果没有固定格式，按内容猜一下高亮语言 */
function guessLanguage(text: string): string {
  const trimmed = text.trimStart()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return LANGUAGE_BY_FORMAT[detectFormat(text)]
  return 'text'
}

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
  /** 结果的语种与下载扩展名由产出它的动作决定：转义/还原出来的是文本，不是格式文档 */
  const [outputMeta, setOutputMeta] = useState<{ language: string; extension: string }>({
    language: LANGUAGE_BY_FORMAT[DEFAULT_DRAFT.target],
    extension: EXTENSION_BY_FORMAT[DEFAULT_DRAFT.target],
  })
  const [outputNotes, setOutputNotes] = useState<string[]>([])
  /** 点「定位」时把错误行交给编辑器，key 变化才会重新闪一次 */
  const [locate, setLocate] = useState<{ line: number; key: number } | null>(null)
  /** 字段跳转：把选区移到键上，key 变化才会重新执行 */
  const [reveal, setReveal] = useState<{ from: number; to: number; key: number } | null>(null)

  const detected = useMemo(() => detectFormat(draft.input), [draft.input])
  const sourceFormat = draft.source === 'auto' ? detected : draft.source
  const tooLarge = draft.input.length > MAX_INPUT_BYTES
  const highlightOff = draft.input.length > MAX_HIGHLIGHT_CHARS
  const fieldFormat = sourceFormat === 'json' || sourceFormat === 'jsonc' ? sourceFormat : null

  const patch = useCallback((next: Partial<FormatDraft>) => {
    // 输入变了，上一次的错误定位与字段跳转就过期了
    if (next.input !== undefined) {
      setLocate(null)
      setReveal(null)
    }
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
      setOutputMeta({ language: LANGUAGE_BY_FORMAT[draft.target], extension: EXTENSION_BY_FORMAT[draft.target] })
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

  /** 转义：不关心输入是不是合法 JSON，任何文本都能变成一个 JSON 字符串字面量 */
  const runEscape = useCallback(() => {
    if (!draft.input) return
    setOutput(escapeJsonString(draft.input))
    setOutputMeta({ language: 'json', extension: 'txt' })
    setOutputNotes([])
  }, [draft.input])

  /** 还原：整段被转义的 JSON、带引号的字面量、裸转义串都能吃 */
  const runUnescape = useCallback(() => {
    if (!draft.input.trim()) return
    try {
      const result = unescapeJsonString(draft.input)
      setOutput(result.text)
      setOutputMeta({ language: guessLanguage(result.text), extension: 'txt' })
      setOutputNotes(result.unknown > 0 ? ['format.note.unknownEscapes'] : [])
    } catch (error) {
      setOutput('')
      setOutputNotes([])
      setDebounced({ signature, status: { kind: 'error', error: toFormatError(error, 'json') } })
    }
  }, [draft.input, signature])

  const clear = useCallback(() => {
    patch({ input: '' })
    setOutput('')
    setOutputNotes([])
  }, [patch])

  const download = useCallback(() => {
    if (!output) return
    saveData(new TextEncoder().encode(output), `formatted.${outputMeta.extension}`, 'text/plain;charset=utf-8')
  }, [output, outputMeta.extension])

  const renderedOutput = output.length > MAX_RENDER_CHARS ? `${output.slice(0, MAX_RENDER_CHARS)}\n…` : output
  const truncated = output.length > MAX_RENDER_CHARS
  const inputLines = draft.input ? draft.input.split('\n').length : 0
  const notes = [...new Set(outputNotes)]
  const sortLocked = draft.target === 'jsonc'

  return (
    <ToolFill>
      <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-border-200/40 px-4 py-2">
        <span className="text-[length:var(--fs-xs)] text-text-500">{t('format.indent')}</span>
        <Segmented
          label={t('format.indent')}
          value={String(draft.indent)}
          onChange={next => patch({ indent: Number(next) })}
          options={[
            { value: '2', label: t('format.indentSize', { size: 2 }) },
            { value: '4', label: t('format.indentSize', { size: 4 }) },
          ]}
        />
        <span title={sortLocked ? t('format.sortKeysLocked') : undefined}>
          <Toggle
            checked={draft.sortKeys}
            onChange={next => patch({ sortKeys: next })}
            label={t('format.sortKeys')}
            disabled={sortLocked}
          />
        </span>
        <Toggle
          checked={draft.minify}
          onChange={next => patch({ minify: next })}
          label={t('format.minify')}
          disabled={draft.target !== 'json' && draft.target !== 'jsonc'}
        />

        <div className="flex-1" />

        {/* 动作按钮成组，窄容器里整体换到第二行，不留下孤零零的「转换」 */}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={runConvert}>
            {t('format.convert')}
          </Button>
          <Button variant="secondary" size="sm" onClick={runValidate}>
            {t('format.validate')}
          </Button>
          <span className="h-4 w-px bg-border-200/60" aria-hidden="true" />
          <Button variant="ghost" size="sm" onClick={runEscape} title={t('format.escapeTitle')}>
            {t('format.escape')}
          </Button>
          <Button variant="ghost" size="sm" onClick={runUnescape} title={t('format.unescapeTitle')}>
            {t('format.unescape')}
          </Button>
          <span className="h-4 w-px bg-border-200/60" aria-hidden="true" />
          <Button variant="ghost" size="sm" onClick={() => patch({ input: SAMPLE })}>
            {t('format.sample')}
          </Button>
          <Button variant="ghost" size="sm" onClick={clear}>
            <TrashIcon size={13} />
            {t('common.clear')}
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 overflow-y-auto px-4 py-3 @min-[680px]:grid-cols-2 @min-[680px]:grid-rows-1">
        <section className="@container flex min-h-[140px] min-w-0 flex-col overflow-hidden rounded-xl border border-border-200/50 bg-bg-000/70 focus-within:border-accent-main-100/50">
          <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border-200/40 pl-3 pr-1.5">
            <span className="shrink-0 text-[length:var(--fs-xs)] text-text-300 @max-[420px]:hidden">
              {t('format.input')}
            </span>
            <Segmented
              label={t('format.source')}
              value={draft.source}
              onChange={next => patch({ source: next })}
              className="shrink-0 flex-nowrap"
              options={[
                { value: 'auto', label: t('format.auto') },
                ...DATA_FORMATS.map(format => ({ value: format, label: t(formatKey(format)) })),
              ]}
            />
            <span
              data-detected-format
              className="min-w-0 flex-1 truncate font-mono text-[length:var(--fs-xxs)] text-text-500 @max-[360px]:hidden"
            >
              {[
                draft.source === 'auto' ? t(formatKey(detected)) : null,
                inputLines > 0 ? t('format.stats.lines', { value: inputLines }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <FieldJumpMenu
              text={draft.input}
              format={fieldFormat}
              onJump={entry => setReveal({ from: entry.from, to: entry.to, key: Date.now() })}
            />
          </div>
          <div className="min-h-0 flex-1">
            <CodePreview
              code={draft.input}
              language={LANGUAGE_BY_FORMAT[sourceFormat]}
              readOnly={false}
              wordWrap
              ariaLabel={t('format.input')}
              placeholder={t('format.inputPlaceholder')}
              extraExtensions={FOLD_EXTENSIONS}
              reveal={reveal}
              targetLine={locate?.line ?? null}
              targetKey={locate ? String(locate.key) : 'none'}
              onChange={next => patch({ input: next })}
            />
          </div>
        </section>

        <section className="@container flex min-h-[140px] min-w-0 flex-col overflow-hidden rounded-xl border border-border-200/50 bg-bg-000/70">
          <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border-200/40 pl-3 pr-1">
            <span className="shrink-0 text-[length:var(--fs-xs)] text-text-300 @max-[420px]:hidden">
              {t('format.output')}
            </span>
            <Segmented
              label={t('format.target')}
              value={draft.target}
              onChange={next =>
                // JSONC 目标下排序键不成立（挪键会带走注释），顺手把开关复位
                patch(next === 'jsonc' ? { target: next, sortKeys: false } : { target: next })
              }
              className="shrink-0 flex-nowrap"
              options={DATA_FORMATS.map(format => ({ value: format, label: t(formatKey(format)) }))}
            />
            <div className="flex-1" />
            {output && (
              <>
                <CopyAction
                  text={output}
                  label={t('common.copy')}
                  copiedLabel={t('common.copied')}
                  className="shrink-0 @max-[420px]:[&>span]:hidden"
                />
                <button
                  type="button"
                  onClick={download}
                  aria-label={t('common.download')}
                  title={t('common.download')}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-400 transition-colors hover:bg-bg-200 hover:text-text-100"
                >
                  <DownloadIcon size={13} />
                </button>
              </>
            )}
          </div>
          <div className="min-h-0 flex-1">
            <CodePreview
              code={renderedOutput}
              language={outputMeta.language}
              wordWrap
              ariaLabel={t('format.output')}
              placeholder={t('format.outputPlaceholder')}
              extraExtensions={FOLD_EXTENSIONS}
            />
          </div>
        </section>
      </div>

      <div className="shrink-0 border-t border-border-200/40 bg-bg-100/85 px-4 py-1.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusLine status={status} onLocate={line => setLocate({ line, key: Date.now() })} />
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
        {highlightOff && (
          <p className="mt-1 text-[length:var(--fs-xs)] text-text-500">{t('format.note.highlightOff')}</p>
        )}
        {truncated && <p className="mt-1 text-[length:var(--fs-xs)] text-warning-100">{t('format.truncated')}</p>}
      </div>
    </ToolFill>
  )
}

function StatusLine({ status, onLocate }: { status: Status; onLocate: (line: number) => void }) {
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
          onClick={() => onLocate(error.line as number)}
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
