import { describe, expect, it } from 'vitest'
import { crc32, createZip } from './zip'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function entryText(zip: Uint8Array, name: string): string {
  const text = decoder.decode(zip)
  const start = text.indexOf(name) + name.length
  return text.slice(start).split('PK')[0]
}

describe('createZip', () => {
  it('computes the standard CRC32 for a known input', () => {
    expect(crc32(encoder.encode('hello'))).toBe(0x3610a686)
    expect(crc32(new Uint8Array())).toBe(0)
  })

  it('writes a store archive with both files and a valid end record', () => {
    const zip = createZip(
      [
        { name: 'id_ed25519', data: encoder.encode('PRIVATE'), mode: 0o600 },
        { name: 'id_ed25519.pub', data: encoder.encode('PUBLIC') },
      ],
      new Date(2026, 11, 6, 12, 0, 0),
    )

    const view = new DataView(zip.buffer)
    expect(view.getUint32(0, true)).toBe(0x04034b50)

    const eocd = zip.length - 22
    expect(view.getUint32(eocd, true)).toBe(0x06054b50)
    expect(view.getUint16(eocd + 8, true)).toBe(2)
    expect(view.getUint16(eocd + 10, true)).toBe(2)

    const centralOffset = view.getUint32(eocd + 16, true)
    expect(centralOffset).toBeGreaterThan(0)
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50)
    // 中央目录长度必须正好等于 EOCD 起点到它与的距离
    expect(view.getUint32(eocd + 12, true)).toBe(eocd - centralOffset)

    expect(entryText(zip, 'id_ed25519')).toBe('PRIVATE')
    expect(entryText(zip, 'id_ed25519.pub')).toBe('PUBLIC')
    // 私钥的 Unix 权限位随包写入，解压后即 0600
    expect(view.getUint32(centralOffset + 38, true) >>> 16).toBe(0o100600)
  })

  it('rejects an empty archive', () => {
    expect(() => createZip([])).toThrow()
  })
})
