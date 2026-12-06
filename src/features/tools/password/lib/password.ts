/**
 * 无偏随机数与密码生成。
 *
 * 随机源固定为 `crypto.getRandomValues`：它在非安全上下文（局域网 HTTP）里也可用，
 * 只有 `crypto.subtle` 受限，所以密码 / 随机密钥 / Ed25519 全环境可用。
 */

/** 拒绝采样取 [0, maxExclusive) 的整数，避免 256 % max 带来的模偏差 */
export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error(`secureRandomInt: 上界必须是正整数，收到 ${maxExclusive}`)
  }
  if (maxExclusive === 1) return 0
  if (maxExclusive > 256) {
    // 需要多字节合并时递归扩大范围，保证无偏
    const bytesNeeded = Math.ceil(Math.log2(maxExclusive) / 8)
    const limit = 256 ** bytesNeeded - (256 ** bytesNeeded % maxExclusive)
    for (;;) {
      const bytes = secureRandomBytes(bytesNeeded)
      let value = 0
      for (const byte of bytes) value = value * 256 + byte
      if (value < limit) return value % maxExclusive
    }
  }

  const limit = 256 - (256 % maxExclusive)
  const buffer = new Uint8Array(1)
  for (;;) {
    crypto.getRandomValues(buffer)
    if (buffer[0] < limit) return buffer[0] % maxExclusive
  }
}

export function secureRandomBytes(length: number): Uint8Array {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error(`secureRandomBytes: 长度必须是非负整数，收到 ${length}`)
  }
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return bytes
}

/** 就地 Fisher–Yates 洗牌，随机源与上面一致 */
export function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1)
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }
  return items
}

export interface PasswordOptions {
  length: number
  lowercase: boolean
  uppercase: boolean
  digits: boolean
  symbols: boolean
  /** 参与生成的符号，仅在 symbols 为 true 时生效 */
  symbolSet: string
  /** 去掉 0 O 1 l I | 等易混淆字符 */
  excludeAmbiguous: boolean
  /** 每个勾选的字符集至少出现一次 */
  requireEachClass: boolean
}

export const DEFAULT_SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/'
export const AMBIGUOUS_CHARS = '0O1lI|'

export interface Charset {
  lowercase: string
  uppercase: string
  digits: string
  symbols: string
}

function dedupe(chars: string): string {
  return Array.from(new Set(Array.from(chars))).join('')
}

function stripAmbiguous(chars: string): string {
  const ambiguous = new Set(Array.from(AMBIGUOUS_CHARS))
  return Array.from(chars)
    .filter(char => !ambiguous.has(char))
    .join('')
}

export const MIN_PASSWORD_LENGTH = 4
export const MAX_PASSWORD_LENGTH = 128

/** 按选项算出实际可用的字符集（去重 + 可选去易混淆） */
export function resolvePools(options: PasswordOptions): { pools: string[]; pool: string } {
  const raw: string[] = []
  if (options.lowercase) raw.push('abcdefghijklmnopqrstuvwxyz')
  if (options.uppercase) raw.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
  if (options.digits) raw.push('0123456789')
  if (options.symbols && options.symbolSet) raw.push(options.symbolSet)

  const pools = raw.map(chars => dedupe(options.excludeAmbiguous ? stripAmbiguous(chars) : chars)).filter(Boolean)
  const pool = dedupe(pools.join(''))
  return { pools, pool }
}

export function describeError(options: PasswordOptions): string | null {
  if (!Number.isInteger(options.length)) return 'password.error.lengthInteger'
  if (options.length < MIN_PASSWORD_LENGTH) return 'password.error.tooShort'
  if (options.length > MAX_PASSWORD_LENGTH) return 'password.error.tooLong'
  const { pools, pool } = resolvePools(options)
  if (pool.length === 0) return 'password.error.emptyPool'
  if (options.requireEachClass && pools.length > options.length) return 'password.error.classesExceedLength'
  return null
}

/** 熵（bit）：长度 × log2(字符池大小) */
export function passwordEntropy(options: PasswordOptions): number {
  const { pool } = resolvePools(options)
  if (pool.length === 0 || options.length <= 0) return 0
  return options.length * Math.log2(pool.length)
}

/**
 * 生成密码。
 *
 * 「每类至少一个」的实现顺序很关键：先每类抽 1 个 → 补足剩余长度 → 整体洗牌。
 * 不洗牌的话前几位会固定是各类代表，等于把熵泄露给攻击者的猜测顺序。
 */
export function generatePassword(options: PasswordOptions): string {
  const error = describeError(options)
  if (error) throw new Error(error)

  const { pools, pool } = resolvePools(options)
  const chars: string[] = []

  if (options.requireEachClass) {
    for (const classPool of pools) {
      chars.push(classPool[secureRandomInt(classPool.length)])
    }
  }
  while (chars.length < options.length) {
    chars.push(pool[secureRandomInt(pool.length)])
  }

  return shuffleInPlace(chars).join('')
}
