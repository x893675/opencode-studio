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
