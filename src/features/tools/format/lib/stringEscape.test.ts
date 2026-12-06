import { describe, expect, it } from 'vitest'
import { DataFormatError } from './error'
import { escapeJsonString, unescapeJsonString } from './stringEscape'

describe('escapeJsonString', () => {
  it('wraps the text in a json string literal with escapes', () => {
    expect(escapeJsonString('a\nb"c\\d')).toBe('"a\\nb\\"c\\\\d"')
  })

  it('keeps non-ascii characters readable', () => {
    expect(escapeJsonString('中文')).toBe('"中文"')
  })

  it('escapes an empty string into an empty literal', () => {
    expect(escapeJsonString('')).toBe('""')
  })
})

describe('unescapeJsonString', () => {
  it('parses a full quoted literal', () => {
    expect(unescapeJsonString('"a\\nb"')).toEqual({ text: 'a\nb', bare: false, unknown: 0 })
  })

  it('unescapes a bare sequence without outer quotes', () => {
    expect(unescapeJsonString('line1\\nline2\\tend')).toEqual({ text: 'line1\nline2\tend', bare: true, unknown: 0 })
  })

  it('turns \\u escapes back into characters, including surrogate pairs', () => {
    expect(unescapeJsonString('\\u4e2d\\u6587').text).toBe('中文')
    expect(unescapeJsonString('\\uD83D\\uDE00').text).toBe('😀')
  })

  it('restores a whole escaped json document', () => {
    expect(unescapeJsonString('{\\"a\\":1}').text).toBe('{"a":1}')
  })

  it('leaves unknown escapes untouched and counts them', () => {
    expect(unescapeJsonString('a\\qb')).toEqual({ text: 'a\\qb', bare: true, unknown: 1 })
  })

  it('ignores surrounding whitespace around a literal', () => {
    expect(unescapeJsonString('  "a"  ')).toEqual({ text: 'a', bare: false, unknown: 0 })
  })

  it('fails on empty input', () => {
    expect(() => unescapeJsonString('   ')).toThrow(DataFormatError)
  })

  it('fails on an unterminated literal', () => {
    expect(() => unescapeJsonString('"a')).toThrow(/闭合/)
  })

  it('round-trips arbitrary text', () => {
    const samples = ['', 'a\nb', 'quote " and \\ backslash', '中文 · emoji 😀', '\ttabbed']
    for (const sample of samples) {
      expect(unescapeJsonString(escapeJsonString(sample)).text).toBe(sample)
    }
  })
})
