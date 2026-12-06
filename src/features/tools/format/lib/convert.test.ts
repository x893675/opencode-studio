import { describe, expect, it } from 'vitest'
import { convertData, DataFormatError, parseData, type ConvertOptions } from './convert'

const options: ConvertOptions = { indent: 2, sortKeys: false, minify: false }

describe('JSON', () => {
  it('formats with the requested indent', () => {
    const result = convertData('json', 'json', '{"b":1,"a":[2,3]}', options)
    expect(result.text).toBe('{\n  "b": 1,\n  "a": [\n    2,\n    3\n  ]\n}')
  })

  it('minifies', () => {
    const result = convertData('json', 'json', '{\n  "a": 1\n}', { ...options, minify: true })
    expect(result.text).toBe('{"a":1}')
  })

  it('sorts keys deeply', () => {
    const result = convertData('json', 'json', '{"b":{"z":1,"a":2},"a":0}', { ...options, sortKeys: true })
    expect(result.text).toBe('{\n  "a": 0,\n  "b": {\n    "a": 2,\n    "z": 1\n  }\n}')
  })

  it('reports the error position', () => {
    try {
      parseData('json', '{\n  "a": 1,\n}')
      throw new Error('expected failure')
    } catch (error) {
      expect(error).toBeInstanceOf(DataFormatError)
      const failure = error as DataFormatError
      expect(failure.format).toBe('json')
      expect(failure.line).toBeGreaterThan(0)
    }
  })
})

describe('YAML', () => {
  it('converts to JSON', () => {
    const result = convertData('yaml', 'json', 'name: demo\nlist:\n  - 1\n  - 2\n', options)
    expect(JSON.parse(result.text)).toEqual({ name: 'demo', list: [1, 2] })
  })

  it('reports line and column for syntax errors', () => {
    try {
      parseData('yaml', 'a: 1\nb: [1, 2\n')
      throw new Error('expected failure')
    } catch (error) {
      const failure = error as DataFormatError
      expect(failure).toBeInstanceOf(DataFormatError)
      expect(failure.format).toBe('yaml')
      expect(failure.line).toBeGreaterThanOrEqual(2)
      expect(failure.column).toBeGreaterThanOrEqual(1)
    }
  })

  it('notes multiple documents and converts the first', () => {
    const result = convertData('yaml', 'json', '---\na: 1\n---\nb: 2\n', options)
    expect(JSON.parse(result.text)).toEqual({ a: 1 })
    expect(result.notes).toContain('format.note.multiDocument')
  })

  it('turns TOML datetime values into ISO strings with a note', () => {
    const result = convertData('toml', 'json', 'when = 2026-01-02T03:04:05Z\n', options)
    expect(JSON.parse(result.text)).toEqual({ when: '2026-01-02T03:04:05.000Z' })
    expect(result.notes).toContain('format.note.dateToString')
  })

  it('formats back to yaml without anchors', () => {
    const result = convertData('json', 'yaml', '{"a":{"x":1},"b":{"x":1}}', options)
    expect(result.text).toContain('a:')
    expect(result.text).not.toContain('&')
    expect(result.text).not.toContain('*')
  })
})

describe('TOML', () => {
  it('parses and converts to json', () => {
    const result = convertData('toml', 'json', '[server]\nport = 8080\n', options)
    expect(JSON.parse(result.text)).toEqual({ server: { port: 8080 } })
  })

  it('serializes nested tables', () => {
    const result = convertData('json', 'toml', '{"server":{"port":8080,"host":"localhost"}}', options)
    expect(result.text).toContain('[server]')
    expect(result.text).toContain('port = 8080')
  })

  it('rejects null values with a path', () => {
    expect(() => convertData('json', 'toml', '{"a":{"b":null}}', options)).toThrow(/null.*a\.b/)
  })

  it('rejects top-level arrays', () => {
    expect(() => convertData('json', 'toml', '[1,2,3]', options)).toThrow(/顶层必须是表/)
  })

  it('reports the parse error line', () => {
    try {
      parseData('toml', 'a = 1\nb = \n')
      throw new Error('expected failure')
    } catch (error) {
      const failure = error as DataFormatError
      expect(failure.format).toBe('toml')
      expect(failure.line).toBeGreaterThan(0)
    }
  })
})

describe('cross-format guards', () => {
  it('rejects undefined / bigint / non-finite numbers', () => {
    expect(() => convertData('json', 'yaml', '{"a": 1e999}', options)).toThrow()
  })

  it('keeps empty input an explicit error rather than producing garbage', () => {
    expect(() => parseData('json', '')).toThrow(DataFormatError)
  })

  it('does not silently drop data when converting yaml to toml', () => {
    expect(() => convertData('yaml', 'toml', 'a: null\n', options)).toThrow(/null/)
  })
})

describe('JSONC', () => {
  const annotated = '{\n  // keep me\n  "a": 1,\n}'

  it('keeps comments and trailing commas when the target is jsonc too', () => {
    const result = convertData('jsonc', 'jsonc', annotated, { ...options, indent: 4 })
    expect(result.text).toBe('{\n    // keep me\n    "a": 1,\n}')
    expect(result.notes).toContain('format.note.commentsKept')
  })

  it('drops comments when converting to strict json and says so', () => {
    const result = convertData('jsonc', 'json', annotated, options)
    expect(JSON.parse(result.text)).toEqual({ a: 1 })
    expect(result.notes).toContain('format.note.jsoncDropped')
  })

  it('drops comments when converting to yaml', () => {
    const result = convertData('jsonc', 'yaml', annotated, options)
    expect(result.text).toContain('a: 1')
    expect(result.notes).toContain('format.note.jsoncDropped')
  })

  it('minifies jsonc into plain json', () => {
    const result = convertData('jsonc', 'jsonc', annotated, { ...options, minify: true })
    expect(result.text).toBe('{"a":1}')
    expect(result.notes).toContain('format.note.jsoncDropped')
  })

  it('notes that a comment-free input makes jsonc output identical to json', () => {
    const result = convertData('json', 'jsonc', '{"a":1}', options)
    expect(result.text).toBe(convertData('json', 'json', '{"a":1}', options).text)
    expect(result.notes).toContain('format.note.jsoncSameAsJson')
  })

  it('rejects comments when the source is strict json', () => {
    try {
      parseData('json', annotated)
      throw new Error('expected failure')
    } catch (error) {
      expect(error).toBeInstanceOf(DataFormatError)
      const failure = error as DataFormatError
      expect(failure.message).toContain('JSONC')
      expect(failure.line).toBe(2)
    }
  })

  it('counts block comments and comma-before-close as jsonc features', () => {
    const text = '{\n  /* a */ "x": 1,\n  "y": [1,2,],\n}'
    const result = convertData('jsonc', 'json', text, options)
    expect(result.notes).toContain('format.note.jsoncDropped')
  })

  it('does not treat a url inside a string as a comment', () => {
    const result = convertData('jsonc', 'jsonc', '{"u":"https://a.b//c"}', options)
    expect(result.text).toBe('{\n  "u": "https://a.b//c"\n}')
    expect(result.notes).not.toContain('format.note.commentsKept')
  })
})
