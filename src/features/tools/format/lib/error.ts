import type { DataFormat } from './detect'

/** 解析 / 序列化 / 转换失败：带格式与行列，供 UI 精确定位 */
export class DataFormatError extends Error {
  readonly format: DataFormat
  readonly line?: number
  readonly column?: number

  constructor(format: DataFormat, message: string, line?: number, column?: number) {
    super(message)
    this.name = 'DataFormatError'
    this.format = format
    this.line = line
    this.column = column
  }
}
