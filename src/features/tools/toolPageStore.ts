/**
 * 工具页的跨标签切换草稿（仅内存）。
 *
 * 标签切换会卸载工具页，重新打开时从这里的草稿恢复表单。**只存非敏感内容**：
 * 选项、格式工具的输入文本、时间戳工具的输入与时区。任何生成出来的密码 /
 * 密钥 / 私钥都不允许写进来，刷新即清空。
 */
const drafts = new Map<string, unknown>()

export function readToolDraft<T>(key: string): T | undefined {
  return drafts.get(key) as T | undefined
}

export function writeToolDraft<T>(key: string, value: T): void {
  drafts.set(key, value)
}
