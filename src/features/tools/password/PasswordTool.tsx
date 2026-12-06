import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui'
import { DownloadIcon, KeyIcon, RetryIcon, ShieldIcon, TerminalIcon } from '../../../components/Icons'
import { saveData } from '../../../utils/downloadUtils'
import { CopyAction, Segmented, Toggle, toolInputClass } from '../shared/ToolControls'
import {
  ResultWell,
  ToolGroup,
  ToolModeNav,
  ToolResultColumn,
  ToolRow,
  ToolScroll,
  ToolWorkspace,
} from '../shared/ToolLayout'
import { readToolDraft, writeToolDraft } from '../toolPageStore'
import { encodeSecret, type SecretEncoding } from './lib/encoding'
import { secureRandomBytes } from './lib/password'
import {
  describeError,
  generatePassword,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  passwordEntropy,
  type PasswordOptions,
} from './lib/password'
import { buildOpenSshPrivateKey, type OpenSshPrivateKey } from './lib/ssh'
import { bytesToBase64 } from './lib/encoding'
import { createZip } from './lib/zip'
import {
  defaultComment,
  defaultPrivateKeyFileName,
  generateSshKeyMaterial,
  hasWebCrypto,
  isSshAlgorithmAvailable,
  SSH_KEY_ALGORITHMS,
  type SshKeyAlgorithm,
} from './lib/keys'

const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: 24,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  symbolSet: '!@#$%^&*()-_=+[]{};:,.?/',
  excludeAmbiguous: true,
  requireEachClass: true,
}

interface SecretScenario {
  id: string
  bytes: number
  encoding: SecretEncoding
}

const SECRET_SCENARIOS: SecretScenario[] = [
  { id: 'jwtHs256', bytes: 32, encoding: 'base64url' },
  { id: 'jwtHs512', bytes: 64, encoding: 'base64url' },
  { id: 'totp', bytes: 20, encoding: 'base32' },
  { id: 'aes256', bytes: 32, encoding: 'base64' },
  { id: 'generic', bytes: 32, encoding: 'base64' },
  { id: 'custom', bytes: 32, encoding: 'base64' },
]

type PasswordMode = 'password' | 'secret' | 'ssh'

function strengthKey(bits: number): { key: string; className: string } {
  if (bits < 50) return { key: 'password.strength.weak', className: 'bg-danger-100' }
  if (bits < 80) return { key: 'password.strength.medium', className: 'bg-warning-100' }
  if (bits < 120) return { key: 'password.strength.strong', className: 'bg-success-100' }
  return { key: 'password.strength.veryStrong', className: 'bg-accent-main-100' }
}

/** 结果块里的一个只读字段（指纹 / 公钥 / 私钥共用） */
function ResultField({
  label,
  actions,
  children,
}: {
  label: string
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="rounded-lg border border-border-200/40 bg-bg-000/50">
      <div className="flex h-8 items-center gap-2 border-b border-border-200/30 pl-3 pr-1">
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-xxs)] text-text-400">{label}</span>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      <div className="p-3">{children}</div>
    </div>
  )
}

function PasswordPanel() {
  const { t } = useTranslation('tools')
  const [state, setState] = useState(() => {
    const options: PasswordOptions = {
      ...DEFAULT_PASSWORD_OPTIONS,
      ...readToolDraft<Partial<PasswordOptions>>('password:options'),
    }
    const errorKey = describeError(options)
    return { options, password: errorKey ? '' : generatePassword(options) }
  })
  const { options, password } = state

  const errorKey = describeError(options)
  const entropy = passwordEntropy(options)
  const strength = strengthKey(entropy)

  useEffect(() => {
    writeToolDraft('password:options', options)
  }, [options])

  const regenerate = useCallback(() => {
    setState(previous => ({
      ...previous,
      password: describeError(previous.options) ? '' : generatePassword(previous.options),
    }))
  }, [])

  // 选项变化时就地重新生成：放在 setState 的 updater 里，避免 effect 里再写一次 state
  const update = useCallback(<K extends keyof PasswordOptions>(key: K, value: PasswordOptions[K]) => {
    setState(previous => {
      const next = { ...previous.options, [key]: value }
      return { options: next, password: describeError(next) ? '' : generatePassword(next) }
    })
  }, [])

  return (
    <ToolWorkspace>
      <ToolGroup title={t('password.section.password')}>
        <ToolRow label={t('password.length')}>
          <input
            type="range"
            min={MIN_PASSWORD_LENGTH}
            max={MAX_PASSWORD_LENGTH}
            value={options.length}
            aria-label={t('password.length')}
            onChange={event => update('length', Number(event.target.value))}
            className="h-1 min-w-0 flex-1 cursor-pointer accent-[hsl(var(--accent-main-100))]"
          />
          <input
            type="number"
            min={MIN_PASSWORD_LENGTH}
            max={MAX_PASSWORD_LENGTH}
            value={options.length}
            aria-label={t('password.lengthExact')}
            onChange={event => {
              const next = Number(event.target.value)
              if (Number.isFinite(next)) update('length', Math.trunc(next))
            }}
            className={`${toolInputClass} w-16 text-center tabular-nums`}
          />
        </ToolRow>

        <ToolRow label={t('password.charset')}>
          <Toggle
            checked={options.lowercase}
            onChange={next => update('lowercase', next)}
            label={t('password.lowercase')}
          />
          <Toggle
            checked={options.uppercase}
            onChange={next => update('uppercase', next)}
            label={t('password.uppercase')}
          />
          <Toggle checked={options.digits} onChange={next => update('digits', next)} label={t('password.digits')} />
          <Toggle checked={options.symbols} onChange={next => update('symbols', next)} label={t('password.symbols')} />
        </ToolRow>

        {options.symbols && (
          <ToolRow label={t('password.symbolSet')} hint={t('password.symbolSetHint')}>
            <input
              type="text"
              value={options.symbolSet}
              aria-label={t('password.symbolSet')}
              onChange={event => update('symbolSet', event.target.value)}
              className={`${toolInputClass} w-full font-mono`}
            />
          </ToolRow>
        )}

        <ToolRow label={t('password.options')}>
          <Toggle
            checked={options.excludeAmbiguous}
            onChange={next => update('excludeAmbiguous', next)}
            label={t('password.excludeAmbiguous')}
          />
          <Toggle
            checked={options.requireEachClass}
            onChange={next => update('requireEachClass', next)}
            label={t('password.requireEachClass')}
          />
        </ToolRow>

        {errorKey && <p className="mt-1 text-[length:var(--fs-xs)] text-danger-100">{t(errorKey)}</p>}
      </ToolGroup>

      <ToolResultColumn>
        <ResultWell
          title={t('password.result')}
          actions={
            <>
              <CopyAction text={password} label={t('common.copy')} copiedLabel={t('common.copied')} />
              <Button variant="ghost" size="sm" onClick={regenerate} disabled={Boolean(errorKey)}>
                <RetryIcon size={13} />
                {t('common.regenerate')}
              </Button>
            </>
          }
        >
          <code
            data-password-output
            className="block min-h-[3.5rem] break-all font-mono text-[length:var(--fs-lg)] leading-relaxed text-text-100"
          >
            {password || '—'}
          </code>
          <div className="mt-3 flex items-center gap-2">
            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-bg-200">
              <div
                className={`h-full rounded-full transition-all ${strength.className}`}
                style={{ width: `${Math.min(100, (entropy / 140) * 100)}%` }}
              />
            </div>
            <span className="text-[length:var(--fs-xs)] text-text-400" data-password-strength>
              {t(strength.key)} · {Math.round(entropy)} bit · {t('password.charCount', { count: options.length })}
            </span>
          </div>
        </ResultWell>
      </ToolResultColumn>
    </ToolWorkspace>
  )
}

function SecretPanel() {
  const { t } = useTranslation('tools')
  const [bytes, setBytes] = useState<Uint8Array>(() => secureRandomBytes(32))
  const [encoding, setEncoding] = useState<SecretEncoding>('base64')
  const [scenario, setScenario] = useState('generic')

  const value = useMemo(() => encodeSecret(bytes, encoding), [bytes, encoding])

  const regenerate = useCallback(
    (length = bytes.length) => {
      setBytes(secureRandomBytes(length))
    },
    [bytes.length],
  )

  const applyScenario = useCallback((next: SecretScenario) => {
    setScenario(next.id)
    if (next.id === 'custom') return
    setEncoding(next.encoding)
    setBytes(secureRandomBytes(next.bytes))
  }, [])

  return (
    <ToolWorkspace>
      <ToolGroup title={t('password.section.secret')}>
        <div className="py-1">
          <div className="mb-1.5 text-[length:var(--fs-xs)] text-text-300">{t('password.scenario')}</div>
          <div role="radiogroup" aria-label={t('password.scenario')} className="flex flex-wrap items-center gap-1">
            {SECRET_SCENARIOS.map(item => {
              const active = scenario === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => applyScenario(item)}
                  className={`h-6 rounded-md px-2 text-[length:var(--fs-xs)] transition-colors ${
                    active
                      ? 'bg-accent-main-100/15 text-accent-main-100'
                      : 'text-text-400 hover:bg-bg-200 hover:text-text-100'
                  }`}
                >
                  {t(`password.scenarios.${item.id}`)}
                </button>
              )
            })}
          </div>
        </div>

        <ToolRow label={t('password.bytes')} hint={t('password.bytesHint')}>
          <input
            type="number"
            min={1}
            max={128}
            value={bytes.length}
            aria-label={t('password.bytes')}
            onChange={event => {
              const next = Math.max(1, Math.min(128, Math.trunc(Number(event.target.value) || 1)))
              setScenario('custom')
              regenerate(next)
            }}
            className={`${toolInputClass} w-16 text-center tabular-nums`}
          />
        </ToolRow>

        <ToolRow label={t('password.encoding')}>
          <Segmented
            label={t('password.encoding')}
            value={encoding}
            onChange={next => {
              setScenario('custom')
              setEncoding(next)
            }}
            options={[
              { value: 'base64', label: 'base64' },
              { value: 'base64url', label: 'base64url' },
              { value: 'hex', label: 'hex' },
              { value: 'base32', label: 'base32' },
            ]}
          />
        </ToolRow>

        <p className="mt-1 text-[length:var(--fs-xs)] leading-relaxed text-text-500">
          {t(`password.scenarios.${scenario}Hint`)}
        </p>
      </ToolGroup>

      <ToolResultColumn>
        <ResultWell
          title={t('password.result')}
          actions={
            <>
              <CopyAction text={value} label={t('common.copy')} copiedLabel={t('common.copied')} />
              <Button variant="ghost" size="sm" onClick={() => regenerate()}>
                <RetryIcon size={13} />
                {t('common.regenerate')}
              </Button>
            </>
          }
        >
          <code
            data-secret-output
            className="block min-h-[3.5rem] break-all font-mono text-[length:var(--fs-lg)] leading-relaxed text-text-100"
          >
            {value}
          </code>
          <p className="mt-3 text-[length:var(--fs-xs)] text-text-400">
            {bytes.length} B · {encoding} · {bytes.length * 8} bit
          </p>
        </ResultWell>
      </ToolResultColumn>
    </ToolWorkspace>
  )
}

/** 只保留 BEGIN/END 两行，中间的 base64 用 • 遮住（避免私钥被旁人或录屏直接看走） */
function maskPrivateKey(text: string): string {
  const lines = text.trimEnd().split('\n')
  return lines
    .map((line, index) =>
      index === 0 || index === lines.length - 1 ? line : '•'.repeat(Math.min(64, Math.max(8, line.length))),
    )
    .join('\n')
}

const SSH_ALGORITHM_LABELS: Record<SshKeyAlgorithm, string> = {
  ed25519: 'Ed25519',
  'rsa-2048': 'RSA 2048',
  'rsa-3072': 'RSA 3072',
  'rsa-4096': 'RSA 4096',
  'ecdsa-p256': 'ECDSA P-256',
}

function SshPanel() {
  const { t } = useTranslation('tools')
  const [algorithm, setAlgorithm] = useState<SshKeyAlgorithm>('ed25519')
  const [comment, setComment] = useState(defaultComment)
  const [passphrase, setPassphrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<OpenSshPrivateKey | null>(null)
  const [revealPrivate, setRevealPrivate] = useState(false)

  const fileName = defaultPrivateKeyFileName(algorithm)
  const webCryptoAvailable = hasWebCrypto()

  const generate = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const key = await generateSshKeyMaterial(algorithm)
      setResult(buildOpenSshPrivateKey({ key, comment, passphrase }))
      setRevealPrivate(false)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught)
      setError(t(`password.ssh.error.${message.includes('insecureContext') ? 'insecureContext' : 'failed'}`))
      setResult(null)
    } finally {
      setBusy(false)
    }
  }, [algorithm, comment, passphrase, t])

  const privateKeyBase64 = useMemo(() => (result ? bytesToBase64(new TextEncoder().encode(result.text)) : ''), [result])

  /** 私钥 + 公钥打成一个 zip：私钥以 0600 打包，解压即可用 */
  const downloadPair = useCallback(() => {
    if (!result) return
    const encoder = new TextEncoder()
    const zip = createZip([
      { name: fileName, data: encoder.encode(result.text), mode: 0o600 },
      { name: `${fileName}.pub`, data: encoder.encode(`${result.publicKeyLine}\n`), mode: 0o644 },
    ])
    saveData(zip, `${fileName}.zip`, 'application/zip')
  }, [fileName, result])

  // 换算法后旧结果不再对应新算法，直接清掉避免误下载
  useEffect(() => {
    setResult(null)
  }, [algorithm])

  const downloads = result && (
    <Button variant="ghost" size="sm" onClick={downloadPair}>
      <DownloadIcon size={13} />
      {t('password.ssh.downloadPair')}
    </Button>
  )

  return (
    <ToolWorkspace>
      <ToolGroup title={t('password.section.ssh')}>
        <ToolRow label={t('password.ssh.algorithm')}>
          <Segmented
            label={t('password.ssh.algorithm')}
            value={algorithm}
            onChange={next => setAlgorithm(next)}
            options={SSH_KEY_ALGORITHMS.map(value => ({
              value,
              label: SSH_ALGORITHM_LABELS[value],
              disabled: !isSshAlgorithmAvailable(value),
            }))}
          />
        </ToolRow>

        {!webCryptoAvailable && (
          <p className="mb-2 rounded-md border border-warning-100/30 bg-warning-bg/40 px-2 py-1.5 text-[length:var(--fs-xs)] text-warning-100">
            {t('password.ssh.insecureContext')}
          </p>
        )}

        <ToolRow label={t('password.ssh.comment')}>
          <input
            type="text"
            value={comment}
            aria-label={t('password.ssh.comment')}
            onChange={event => setComment(event.target.value)}
            placeholder={t('password.ssh.commentPlaceholder')}
            className={`${toolInputClass} w-full`}
          />
        </ToolRow>

        <ToolRow label={t('password.ssh.passphrase')} hint={t('password.ssh.passphraseHint')}>
          <input
            type="password"
            value={passphrase}
            aria-label={t('password.ssh.passphrase')}
            onChange={event => setPassphrase(event.target.value)}
            placeholder={t('password.ssh.passphrasePlaceholder')}
            autoComplete="new-password"
            className={`${toolInputClass} w-full`}
          />
        </ToolRow>

        <div className="pt-2">
          <Button size="sm" onClick={() => void generate()} isLoading={busy}>
            <ShieldIcon size={13} />
            {t('password.ssh.generate')}
          </Button>
        </div>

        {error && <p className="pt-2 text-[length:var(--fs-xs)] text-danger-100">{error}</p>}
      </ToolGroup>

      <ToolResultColumn>
        <ResultWell title={t('password.result')} actions={downloads}>
          {result ? (
            <div className="space-y-2">
              <ResultField
                label={t('password.ssh.fingerprint')}
                actions={
                  <CopyAction text={result.fingerprint} label={t('common.copy')} copiedLabel={t('common.copied')} />
                }
              >
                <code className="block break-all font-mono text-[length:var(--fs-xs)] text-text-200">
                  {result.fingerprint}
                </code>
              </ResultField>

              <ResultField
                label={t('password.ssh.publicKey')}
                actions={
                  <CopyAction text={result.publicKeyLine} label={t('common.copy')} copiedLabel={t('common.copied')} />
                }
              >
                <code
                  data-ssh-public-key
                  className="block break-all font-mono text-[length:var(--fs-xs)] leading-relaxed text-text-200"
                >
                  {result.publicKeyLine}
                </code>
              </ResultField>

              <ResultField
                label={`${t('password.ssh.privateKey')}${
                  result.encrypted ? '' : ` · ${t('password.ssh.unencrypted')}`
                }`}
                actions={
                  <>
                    <button
                      type="button"
                      onClick={() => setRevealPrivate(value => !value)}
                      className="h-7 rounded-md px-2 text-[length:var(--fs-xxs)] text-text-400 hover:bg-bg-200 hover:text-text-100"
                    >
                      {revealPrivate ? t('common.hide') : t('common.show')}
                    </button>
                    <CopyAction text={result.text} label={t('common.copy')} copiedLabel={t('common.copied')} />
                    <CopyAction
                      text={privateKeyBase64}
                      label={t('password.ssh.copyBase64')}
                      copiedLabel={t('common.copied')}
                      title={t('password.ssh.copyBase64Hint')}
                    />
                  </>
                }
              >
                <pre
                  data-ssh-private-key
                  className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[length:var(--fs-xs)] leading-relaxed text-text-300"
                >
                  {revealPrivate ? result.text : maskPrivateKey(result.text)}
                </pre>
              </ResultField>

              <p className="text-[length:var(--fs-xs)] leading-relaxed text-warning-100">
                {t('password.ssh.permissionHint')}
              </p>
            </div>
          ) : (
            <p className="py-8 text-center text-[length:var(--fs-xs)] text-text-500">{t('password.ssh.empty')}</p>
          )}
        </ResultWell>
      </ToolResultColumn>
    </ToolWorkspace>
  )
}

const MODE_DESCRIPTION_KEYS: Record<PasswordMode, string> = {
  password: 'password.passwordDescription',
  secret: 'password.secretDescription',
  ssh: 'password.ssh.description',
}

/**
 * 三个生成器一次只露一个：模式切换在顶部，参数在左、结果在右。
 *
 * 三个面板都保持挂载（用 `hidden` 隐藏），这样切回某个模式时上一次生成的结果
 * 还在，也不会因为重新挂载而悄悄重新生成。
 */
export function PasswordTool() {
  const { t } = useTranslation('tools')
  const [mode, setMode] = useState<PasswordMode>('password')

  return (
    <ToolScroll>
      <div className="mb-3">
        <ToolModeNav
          label={t('password.modeLabel')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'password', label: t('password.modes.password'), icon: <KeyIcon size={14} /> },
            { value: 'secret', label: t('password.modes.secret'), icon: <ShieldIcon size={14} /> },
            { value: 'ssh', label: t('password.modes.ssh'), icon: <TerminalIcon size={14} /> },
          ]}
        />
        <p className="mt-2 text-[length:var(--fs-xs)] text-text-400">{t(MODE_DESCRIPTION_KEYS[mode])}</p>
      </div>

      <div hidden={mode !== 'password'}>
        <PasswordPanel />
      </div>
      <div hidden={mode !== 'secret'}>
        <SecretPanel />
      </div>
      <div hidden={mode !== 'ssh'}>
        <SshPanel />
      </div>

      <p className="mt-3 text-[length:var(--fs-xxs)] leading-relaxed text-text-500">{t('common.localOnly')}</p>
    </ToolScroll>
  )
}
