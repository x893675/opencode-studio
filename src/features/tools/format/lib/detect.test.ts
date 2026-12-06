import { describe, expect, it } from 'vitest'
import { detectFormat } from './detect'

describe('detectFormat', () => {
  it('detects json by parsing it', () => {
    expect(detectFormat('{"a": 1}')).toBe('json')
    expect(detectFormat('[1, 2, 3]')).toBe('json')
  })

  it('falls back to yaml for flow-style documents that are not valid json', () => {
    expect(detectFormat('{a: 1, b: [2, 3]}')).toBe('yaml')
  })

  it('detects jsonc when comments or trailing commas make strict json fail', () => {
    expect(detectFormat('{\n  // comment\n  "a": 1\n}')).toBe('jsonc')
    expect(detectFormat('{\n  /* block */\n  "a": 1\n}')).toBe('jsonc')
    expect(detectFormat('{"a": 1,}')).toBe('jsonc')
    expect(detectFormat('[1, 2,]')).toBe('jsonc')
  })

  it('does not label broken json as jsonc', () => {
    // 少一个逗号：JSONC 也过不了，仍然交回 yaml 判定
    expect(detectFormat('{\n  "a": 1\n  "b": 2\n}')).not.toBe('jsonc')
    expect(detectFormat('{"a": }')).not.toBe('jsonc')
  })

  it('reports broken json as json instead of handing it to yaml', () => {
    expect(detectFormat('{"a":1, "b": [1, 2')).toBe('json')
    expect(detectFormat('[1, 2')).toBe('json')
    // 键没有引号仍然是 YAML 的流式写法
    expect(detectFormat('{a: 1}')).toBe('yaml')
    expect(detectFormat('[a, b]')).not.toBe('json')
  })

  it('keeps a url inside a string from looking like a comment', () => {
    expect(detectFormat('{"url": "https://example.com"}')).toBe('json')
  })

  it('detects toml tables and key/value lines', () => {
    expect(detectFormat('[server]\nport = 8080')).toBe('toml')
    expect(detectFormat('name = "demo"\nversion = "1.0"')).toBe('toml')
  })

  it('detects yaml key/value and document markers', () => {
    expect(detectFormat('name: demo\nversion: 1.0')).toBe('yaml')
    expect(detectFormat('---\nname: demo')).toBe('yaml')
    expect(detectFormat('- a\n- b')).toBe('yaml')
  })

  it('defaults empty input to json', () => {
    expect(detectFormat('   ')).toBe('json')
  })
})
