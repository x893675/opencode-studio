// ============================================
// themeStore 默认值
//
// 这些默认值直接决定新用户第一眼看到什么，改错不会有类型错误、也不会有
// 运行时异常，只能靠测试钉住。store 是单例、在 import 时读 localStorage，
// 所以每个用例都要 resetModules 后重新 import 才能拿到「全新安装」的状态。
// ============================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  localStorage.clear()
  vi.resetModules()
})

async function freshStore() {
  const { themeStore } = await import('./themeStore')
  return themeStore
}

describe('themeStore 默认值', () => {
  it('输入框选择器默认是「汇总菜单」，图标模式选过之后仍能读回', async () => {
    expect((await freshStore()).composerSelectorStyle).toBe('seat')

    // 默认值翻转后，反序列化不能再写成 `=== 'seat' ? 'seat' : DEFAULT`：
    // 那样 'icons' 会被默认值吃掉，用户选了图标模式刷新后又变回汇总菜单
    localStorage.setItem('composer-selector-style', 'icons')
    vi.resetModules()
    expect((await freshStore()).composerSelectorStyle).toBe('icons')
  })

  it('思考过程显示默认关闭，其余模式都能在刷新后读回，非法值回落到默认 off', async () => {
    expect((await freshStore()).reasoningDisplayMode).toBe('off')

    // 默认值翻转后，反序列化不能再写成 `=== 'off' ? 'off' : DEFAULT`：
    // 那样 markdown / capsule / italic 都会被默认值吃掉
    for (const mode of ['capsule', 'italic', 'markdown'] as const) {
      localStorage.setItem('reasoning-display-mode', mode)
      vi.resetModules()
      expect((await freshStore()).reasoningDisplayMode).toBe(mode)
    }

    localStorage.setItem('reasoning-display-mode', 'bogus')
    vi.resetModules()
    expect((await freshStore()).reasoningDisplayMode).toBe('off')
  })

  it('用户长消息默认折叠', async () => {
    expect((await freshStore()).collapseUserMessages).toBe(true)
  })

  it('过程折叠默认开启，用户显式关掉后刷新仍保持关闭', async () => {
    expect((await freshStore()).processCollapseEnabled).toBe(true)

    localStorage.setItem('process-collapse-enabled', 'false')
    vi.resetModules()
    expect((await freshStore()).processCollapseEnabled).toBe(false)
  })

  it('step 完成信息默认显示模型与完成时刻', async () => {
    const display = (await freshStore()).stepFinishDisplay
    expect(display.model).toBe(true)
    expect(display.completedAt).toBe(true)
    // 其余默认保持原样：token/cache/费用/耗时都在，agent 名称默认不占位
    expect(display.tokens).toBe(true)
    expect(display.agent).toBe(false)
  })
})
