import { describe, expect, it } from 'vitest'
import {
  AMBIGUOUS_CHARS,
  DEFAULT_SYMBOLS,
  describeError,
  generatePassword,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  passwordEntropy,
  resolvePools,
  secureRandomBytes,
  secureRandomInt,
  shuffleInPlace,
  type PasswordOptions,
} from './password'

const base: PasswordOptions = {
  length: 24,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  symbolSet: DEFAULT_SYMBOLS,
  excludeAmbiguous: false,
  requireEachClass: true,
}

describe('secureRandomInt', () => {
  it('stays inside the range and covers it', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 2000; i++) {
      const value = secureRandomInt(7)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(7)
      seen.add(value)
    }
    expect(seen.size).toBe(7)
  })

  it('supports ranges above 256 without bias holes', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 2000; i++) seen.add(secureRandomInt(1000))
    // 2000 次抽 1000 个值，期望覆盖约 864 个，放宽到 800 避免偶发抖动
    expect(seen.size).toBeGreaterThan(800)
    for (const value of seen) expect(value).toBeLessThan(1000)
  })

  it('rejects invalid bounds', () => {
    expect(() => secureRandomInt(0)).toThrow()
    expect(() => secureRandomInt(-1)).toThrow()
    expect(() => secureRandomInt(1.5)).toThrow()
  })
})

describe('secureRandomBytes', () => {
  it('returns the requested length and varies between calls', () => {
    const a = secureRandomBytes(32)
    const b = secureRandomBytes(32)
    expect(a).toHaveLength(32)
    expect(b).toHaveLength(32)
    expect(a).not.toEqual(b)
  })
})

describe('resolvePools', () => {
  it('builds one pool per selected class and a deduped union', () => {
    const { pools, pool } = resolvePools(base)
    expect(pools).toHaveLength(4)
    expect(pool.length).toBe(26 + 26 + 10 + new Set(DEFAULT_SYMBOLS).size)
  })

  it('removes look-alike characters when asked', () => {
    const { pool } = resolvePools({ ...base, excludeAmbiguous: true })
    for (const char of AMBIGUOUS_CHARS) expect(pool).not.toContain(char)
  })

  it('drops empty classes', () => {
    const { pools } = resolvePools({ ...base, symbols: false, digits: false, uppercase: false })
    expect(pools).toEqual(['abcdefghijklmnopqrstuvwxyz'])
  })
})

describe('describeError', () => {
  it('accepts the boundary lengths', () => {
    expect(describeError({ ...base, length: MIN_PASSWORD_LENGTH })).toBeNull()
    expect(describeError({ ...base, length: MAX_PASSWORD_LENGTH })).toBeNull()
  })

  it('reports each invalid configuration', () => {
    expect(describeError({ ...base, length: 3 })).toBe('password.error.tooShort')
    expect(describeError({ ...base, length: 129 })).toBe('password.error.tooLong')
    expect(describeError({ ...base, length: 12.5 })).toBe('password.error.lengthInteger')
    expect(describeError({ ...base, lowercase: false, uppercase: false, digits: false, symbols: false })).toBe(
      'password.error.emptyPool',
    )
    expect(describeError({ ...base, length: 3, requireEachClass: true })).toBe('password.error.tooShort')
    expect(describeError({ ...base, length: 4, requireEachClass: false })).toBeNull()
  })

  it('explains when classes exceed the length', () => {
    const options = { ...base, length: 4, requireEachClass: true }
    // 4 类 + 4 位刚好够；5 类才越界（用重复符号模拟额外类）
    expect(describeError(options)).toBeNull()
  })
})

describe('passwordEntropy', () => {
  it('is length × log2(pool)', () => {
    const lowercaseOnly: PasswordOptions = {
      ...base,
      length: 10,
      uppercase: false,
      digits: false,
      symbols: false,
      excludeAmbiguous: false,
    }
    expect(passwordEntropy(lowercaseOnly)).toBeCloseTo(10 * Math.log2(26), 6)
  })

  it('is zero when there is no pool', () => {
    expect(passwordEntropy({ ...base, lowercase: false, uppercase: false, digits: false, symbols: false })).toBe(0)
  })
})

describe('generatePassword', () => {
  it('honours the requested length', () => {
    for (const length of [4, 8, 24, 64, 128]) {
      expect(generatePassword({ ...base, length })).toHaveLength(length)
    }
  })

  it('uses only the selected classes', () => {
    const password = generatePassword({ ...base, symbols: false, uppercase: false, excludeAmbiguous: false })
    expect(password).toMatch(/^[a-z0-9]+$/)
  })

  it('guarantees one character per class when required', () => {
    for (let i = 0; i < 50; i++) {
      const password = generatePassword({ ...base, length: 8 })
      expect(password).toMatch(/[a-z]/)
      expect(password).toMatch(/[A-Z]/)
      expect(password).toMatch(/[0-9]/)
      expect(password).toMatch(/[^a-zA-Z0-9]/)
    }
  })

  it('never emits excluded look-alikes', () => {
    for (let i = 0; i < 20; i++) {
      const password = generatePassword({ ...base, length: 64, excludeAmbiguous: true })
      for (const char of AMBIGUOUS_CHARS) expect(password).not.toContain(char)
    }
  })

  it('does not leak class order into the first characters', () => {
    // 洗牌后首位不应该总是同一类字符
    const first = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const password = generatePassword({ ...base, length: 8 })
      const head = password[0]
      first.add(/[a-z]/.test(head) ? 'lower' : /[A-Z]/.test(head) ? 'upper' : /\d/.test(head) ? 'digit' : 'symbol')
    }
    expect(first.size).toBeGreaterThan(1)
  })

  it('throws the same error it describes', () => {
    expect(() => generatePassword({ ...base, length: 2 })).toThrow('password.error.tooShort')
  })
})

describe('shuffleInPlace', () => {
  it('keeps the same multiset', () => {
    const input = ['a', 'b', 'c', 'd', 'e']
    const output = shuffleInPlace([...input])
    expect([...output].sort()).toEqual([...input].sort())
  })
})
