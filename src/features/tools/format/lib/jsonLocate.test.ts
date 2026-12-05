import { describe, expect, it } from 'vitest'
import { locateJsonError } from './jsonLocate'

function at(text: string): { line: number; column: number } | null {
  const located = locateJsonError(text)
  if (!located) return null
  const head = text.slice(0, located.index).split('\n')
  return { line: head.length, column: head[head.length - 1].length + 1 }
}

describe('locateJsonError', () => {
  it('accepts valid documents', () => {
    expect(locateJsonError('{"a":[1,2,{"b":null}],"c":"x\\u00e9"}')).toBeNull()
    expect(locateJsonError('  [true, false, -1.5e3]  ')).toBeNull()
  })

  it('finds a missing value', () => {
    expect(at('{\n  "a": 1,\n  "b": ,\n}')).toEqual({ line: 3, column: 8 })
  })

  it('finds a trailing comma', () => {
    expect(at('{\n  "a": 1,\n}')?.line).toBe(3)
  })

  it('finds unterminated strings and escapes', () => {
    // 指向未闭合字符串的起始引号，以及非法转义符的位置
    expect(at('{"a": "oops}')).toEqual({ line: 1, column: 7 })
    expect(at('{"a": "\\q"}')).toEqual({ line: 1, column: 8 })
  })

  it('finds invalid numbers and literals', () => {
    expect(at('{"a": 01}')).toEqual({ line: 1, column: 8 })
    expect(at('{"a": tru}')).toEqual({ line: 1, column: 7 })
  })

  it('finds trailing content after a value', () => {
    expect(at('{"a":1} extra')).toEqual({ line: 1, column: 9 })
  })
})
