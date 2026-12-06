import { describe, expect, it } from 'vitest'
import { buildFieldIndex, MAX_FIELDS } from './fields'

describe('buildFieldIndex', () => {
  it('lists nested object keys and array paths with line numbers', () => {
    const text =
      '{\n  "service": "demo",\n  "limits": {\n    "maxTabs": 24\n  },\n  "features": [{ "name": "chat" }]\n}'
    const { fields, total, truncated } = buildFieldIndex(text, 'json')

    expect(total).toBe(5)
    expect(truncated).toBe(false)
    expect(fields.map(field => field.path)).toEqual([
      'service',
      'limits',
      'limits.maxTabs',
      'features',
      'features[0].name',
    ])
    expect(fields.map(field => field.line)).toEqual([2, 3, 4, 6, 6])
  })

  it('points the selection at the quoted key', () => {
    const text = '{"a": 1}'
    const [field] = buildFieldIndex(text, 'json').fields
    expect(text.slice(field.from, field.to)).toBe('"a"')
  })

  it('reads jsonc with comments and trailing commas', () => {
    const text = '{\n  // 注释\n  "a": 1,\n}'
    expect(buildFieldIndex(text, 'jsonc').fields.map(field => field.path)).toEqual(['a'])
  })

  it('returns nothing when the document cannot be parsed', () => {
    expect(buildFieldIndex('{"a": 1, "b": [1, 2', 'json').fields).toEqual([])
    expect(buildFieldIndex('{"a": 1}', 'jsonc').total).toBe(1)
    // 严格 JSON 不接受注释，路径不可信
    expect(buildFieldIndex('{\n  // x\n  "a": 1\n}', 'json').fields).toEqual([])
  })

  it('caps the list but keeps the real total', () => {
    const text = JSON.stringify(Array.from({ length: MAX_FIELDS + 300 }, (_, index) => ({ index })))
    const { fields, total, truncated } = buildFieldIndex(text, 'json')

    expect(fields).toHaveLength(MAX_FIELDS)
    expect(total).toBe(MAX_FIELDS + 300)
    expect(truncated).toBe(true)
  })

  it('returns an empty index for empty input', () => {
    expect(buildFieldIndex('   ', 'json')).toEqual({ fields: [], total: 0, truncated: false })
  })
})
