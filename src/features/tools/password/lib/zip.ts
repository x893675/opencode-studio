/**
 * 最小 zip 写入器（store，不压缩）。
 *
 * 只服务「一次下载私钥 + 公钥」：两个文件都很小，store 足够，也不需要为了
 * 一个按钮引入 zip 依赖。同时写入 Unix 权限位，解压后私钥直接是 0600。
 */

export interface ZipEntry {
  name: string
  data: Uint8Array
  /** Unix 权限位，例如 0o600；默认 0644 */
  mode?: number
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index++) {
    let value = index
    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let value = 0xffffffff
  for (let index = 0; index < data.length; index++) {
    value = CRC_TABLE[(value ^ data[index]) & 0xff] ^ (value >>> 8)
  }
  return (value ^ 0xffffffff) >>> 0
}

function dosDateTime(date: Date): { time: number; day: number } {
  const year = Math.max(1980, date.getFullYear())
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    day: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  }
}

export function createZip(entries: ZipEntry[], now = new Date()): Uint8Array {
  if (entries.length === 0) throw new Error('zip 至少需要一个文件')

  const encoder = new TextEncoder()
  const items = entries.map(entry => ({ ...entry, nameBytes: encoder.encode(entry.name) }))
  const { time, day } = dosDateTime(now)

  const localSize = items.reduce((sum, item) => sum + 30 + item.nameBytes.length + item.data.length, 0)
  const centralSize = items.reduce((sum, item) => sum + 46 + item.nameBytes.length, 0)

  const buffer = new ArrayBuffer(localSize + centralSize + 22)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  let offset = 0

  const u16 = (value: number) => {
    view.setUint16(offset, value, true)
    offset += 2
  }
  const u32 = (value: number) => {
    view.setUint32(offset, value >>> 0, true)
    offset += 4
  }
  const raw = (value: Uint8Array) => {
    bytes.set(value, offset)
    offset += value.length
  }

  const central: Array<{ item: (typeof items)[number]; localOffset: number; crc: number }> = []

  for (const item of items) {
    const crc = crc32(item.data)
    const localOffset = offset

    u32(0x04034b50) // local file header
    u16(20) // version needed
    u16(0x0800) // UTF-8 文件名
    u16(0) // store
    u16(time)
    u16(day)
    u32(crc)
    u32(item.data.length)
    u32(item.data.length)
    u16(item.nameBytes.length)
    u16(0) // extra
    raw(item.nameBytes)
    raw(item.data)

    central.push({ item, localOffset, crc })
  }

  const centralOffset = offset
  for (const { item, localOffset, crc } of central) {
    u32(0x02014b50) // central directory header
    u16(0x0314) // made by: Unix, 2.0
    u16(20)
    u16(0x0800)
    u16(0)
    u16(time)
    u16(day)
    u32(crc)
    u32(item.data.length)
    u32(item.data.length)
    u16(item.nameBytes.length)
    u16(0) // extra
    u16(0) // comment
    u16(0) // disk
    u16(0) // internal attributes
    u32(((0o100000 | (item.mode ?? 0o644)) << 16) >>> 0)
    u32(localOffset)
    raw(item.nameBytes)
  }

  const centralEnd = offset
  const centralSizeActual = centralEnd - centralOffset

  u32(0x06054b50) // end of central directory
  u16(0)
  u16(0)
  u16(items.length)
  u16(items.length)
  u32(centralSizeActual)
  u32(centralOffset)
  u16(0)

  return bytes
}
