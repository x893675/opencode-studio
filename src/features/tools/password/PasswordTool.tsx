import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui'
import { DownloadIcon, RetryIcon, ShieldIcon } from '../../../components/Icons'
import { saveData } from '../../../utils/downloadUtils'
import { CopyAction, Field, Segmented, Toggle, ToolSection, toolInputClass } from '../shared/ToolControls'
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

function strengthKey(bits: number): { key: string; className: string } {
  if (bits < 50) return { key: 'password.strength.weak', className: 'bg-danger-100' }
  if (bits < 80) return { key: 'password.strength.medium', className: 'bg-warning-100' }
  if (bits < 120) return { key: 'password.strength.strong', className: 'bg-success-100' }
  return { key: 'password.strength.veryStrong', className: 'bg-accent-main-100' }
}

function PasswordSection() {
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
    <ToolSection
      title={t('password.section.password')}
      description={t('password.passwordDescription')}
      actions={
        <Button variant="ghost" size="sm" onClick={regenerate} disabled={Boolean(errorKey)}>
          <RetryIcon size={13} />
          {t('common.regenerate')}
        </Button>
      }
    >
      <Field label={t('password.length')}>
        <input
          type="range"
          min={MIN_PASSWORD_LENGTH}
          max={MAX_PASSWORD_LENGTH}
          value={options.length}
          aria-label={t('password.length')}
          onChange={event => update('length', Number(event.target.value))}
          className="h-1 w-40 cursor-pointer accent-[hsl(var(--accent-main-100))]"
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
      </Field>

      <Field label={t('password.charset')}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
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
        </div>
      </Field>

      {options.symbols && (
        <Field label={t('password.symbolSet')} hint={t('password.symbolSetHint')}>
          <input
            type="text"
            value={options.symbolSet}
            aria-label={t('password.symbolSet')}
            onChange={event => update('symbolSet', event.target.value)}
            className={`${toolInputClass} w-full max-w-xs font-mono`}
          />
        </Field>
      )}

      <Field label={t('password.options')}>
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
      </Field>

      {errorKey && <p className="mt-1 text-[length:var(--fs-xs)] text-danger-100">{t(errorKey)}</p>}

      <div className="mt-3 rounded-lg border border-border-200/60 bg-bg-000 p-3">
        <div className="flex items-start gap-2">
          <code
            data-password-output
            className="min-w-0 flex-1 break-all font-mono text-[length:var(--fs-sm)] leading-relaxed text-text-100"
          >
            {password || '—'}
          </code>
          <CopyAction text={password} label={t('common.copy')} copiedLabel={t('common.copied')} />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-bg-200">
            <div
              className={`h-full rounded-full transition-all ${strength.className}`}
              style={{ width: `${Math.min(100, (entropy / 140) * 100)}%` }}
            />
          </div>
          <span className="text-[length:var(--fs-xs)] text-text-400" data-password-strength>
            {t(strength.key)} · {Math.round(entropy)} bit
          </span>
        </div>
      </div>
    </ToolSection>
  )
}

function SecretSection() {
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
    <ToolSection
      title={t('password.section.secret')}
      description={t('password.secretDescription')}
      actions={
        <Button variant="ghost" size="sm" onClick={() => regenerate()}>
          <RetryIcon size={13} />
          {t('common.regenerate')}
        </Button>
      }
    >
      <Field label={t('password.scenario')}>
        <div className="flex flex-wrap items-center gap-1">
          {SECRET_SCENARIOS.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyScenario(item)}
              className={`h-6 rounded-md px-2 text-[length:var(--fs-xs)] transition-colors ${
                scenario === item.id
                  ? 'bg-accent-main-100/15 text-accent-main-100'
                  : 'text-text-400 hover:bg-bg-200 hover:text-text-100'
              }`}
            >
              {t(`password.scenarios.${item.id}`)}
            </button>
          ))}
        </div>
      </Field>

      <Field label={t('password.bytes')} hint={t('password.bytesHint')}>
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
      </Field>

      <p className="pb-1 text-[length:var(--fs-xs)] text-text-500">{t(`password.scenarios.${scenario}Hint`)}</p>

      <div className="rounded-lg border border-border-200/60 bg-bg-000 p-3">
        <div className="flex items-start gap-2">
          <code
            data-secret-output
            className="min-w-0 flex-1 break-all font-mono text-[length:var(--fs-sm)] leading-relaxed text-text-100"
          >
            {value}
          </code>
          <CopyAction text={value} label={t('common.copy')} copiedLabel={t('common.copied')} />
        </div>
      </div>
    </ToolSection>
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

function SshSection() {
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

  const download = useCallback((content: string, name: string) => {
    saveData(new TextEncoder().encode(content), name, 'text/plain;charset=utf-8')
  }, [])

  // 换算法后旧结果不再对应新算法，直接清掉避免误下载
  useEffect(() => {
    setResult(null)
  }, [algorithm])

  return (
    <ToolSection title={t('password.section.ssh')} description={t('password.ssh.description')}>
      <Field label={t('password.ssh.algorithm')}>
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
      </Field>

      {!webCryptoAvailable && (
        <p className="mb-2 rounded-md border border-warning-100/30 bg-warning-bg/40 px-2 py-1.5 text-[length:var(--fs-xs)] text-warning-100">
          {t('password.ssh.insecureContext')}
        </p>
      )}

      <Field label={t('password.ssh.comment')}>
        <input
          type="text"
          value={comment}
          aria-label={t('password.ssh.comment')}
          onChange={event => setComment(event.target.value)}
          className={`${toolInputClass} w-full max-w-xs`}
        />
      </Field>

      <Field label={t('password.ssh.passphrase')} hint={t('password.ssh.passphraseHint')}>
        <input
          type="password"
          value={passphrase}
          aria-label={t('password.ssh.passphrase')}
          onChange={event => setPassphrase(event.target.value)}
          placeholder={t('password.ssh.passphrasePlaceholder')}
          autoComplete="new-password"
          className={`${toolInputClass} w-full max-w-xs`}
        />
      </Field>

      <div className="flex items-center gap-2 pt-1">
        <Button size="sm" onClick={() => void generate()} isLoading={busy}>
          <ShieldIcon size={13} />
          {t('password.ssh.generate')}
        </Button>
        {result && (
          <>
            <Button variant="secondary" size="sm" onClick={() => download(result.text, fileName)}>
              <DownloadIcon size={13} />
              {t('password.ssh.downloadPrivate')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => download(`${result.publicKeyLine}\n`, `${fileName}.pub`)}
            >
              <DownloadIcon size={13} />
              {t('password.ssh.downloadPublic')}
            </Button>
          </>
        )}
      </div>

      {error && <p className="pt-2 text-[length:var(--fs-xs)] text-danger-100">{error}</p>}

      {result && (
        <div className="mt-3 space-y-2">
          <div className="rounded-lg border border-border-200/60 bg-bg-000 p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[length:var(--fs-xs)] text-text-400">{t('password.ssh.fingerprint')}</span>
              <CopyAction text={result.fingerprint} label={t('common.copy')} copiedLabel={t('common.copied')} />
            </div>
            <code className="block break-all font-mono text-[length:var(--fs-xs)] text-text-200">
              {result.fingerprint}
            </code>
          </div>

          <div className="rounded-lg border border-border-200/60 bg-bg-000 p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[length:var(--fs-xs)] text-text-400">{t('password.ssh.publicKey')}</span>
              <CopyAction text={result.publicKeyLine} label={t('common.copy')} copiedLabel={t('common.copied')} />
            </div>
            <code
              data-ssh-public-key
              className="block break-all font-mono text-[length:var(--fs-xs)] leading-relaxed text-text-200"
            >
              {result.publicKeyLine}
            </code>
          </div>

          <div className="rounded-lg border border-border-200/60 bg-bg-000 p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[length:var(--fs-xs)] text-text-400">
                {t('password.ssh.privateKey')}
                {!result.encrypted && <span className="ml-1 text-warning-100">· {t('password.ssh.unencrypted')}</span>}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRevealPrivate(value => !value)}
                  className="h-7 rounded-md px-2 text-[length:var(--fs-xs)] text-text-400 hover:bg-bg-200 hover:text-text-100"
                >
                  {revealPrivate ? t('common.hide') : t('common.show')}
                </button>
                <CopyAction text={result.text} label={t('common.copy')} copiedLabel={t('common.copied')} />
              </div>
            </div>
            <pre
              data-ssh-private-key
              className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[length:var(--fs-xs)] leading-relaxed text-text-300"
            >
              {revealPrivate ? result.text : maskPrivateKey(result.text)}
            </pre>
          </div>

          <p className="text-[length:var(--fs-xs)] leading-relaxed text-warning-100">
            {t('password.ssh.permissionHint')}
          </p>
        </div>
      )}
    </ToolSection>
  )
}

export function PasswordTool() {
  return (
    <div className="space-y-3">
      <PasswordSection />
      <SecretSection />
      <SshSection />
    </div>
  )
}
