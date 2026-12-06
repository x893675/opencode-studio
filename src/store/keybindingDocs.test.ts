import { describe, expect, it } from 'vitest'
import doc from '../../docs/keybindings.md?raw'
import { getKeybindingDefinitions } from './keybindingStore'

// 文档与注册表的一致性护栏：动作增删、默认值「未设置」这两类最容易漂移
const rows = doc.split('\n').filter((line: string) => line.startsWith('|'))

describe('docs/keybindings.md', () => {
  it('documents every keybinding action', () => {
    const missing = getKeybindingDefinitions()
      .map(definition => definition.action)
      .filter(action => !doc.includes(`\`${action}\``))
    expect(missing).toEqual([])
  })

  it('marks actions without a default binding as 未设置', () => {
    const unsetActions = getKeybindingDefinitions()
      .filter(definition => !definition.key)
      .map(definition => definition.action)

    expect(unsetActions.length).toBeGreaterThan(0)
    for (const action of unsetActions) {
      const row = rows.find((line: string) => line.includes(`\`${action}\``))
      expect(row, `missing row for ${action}`).toBeTruthy()
      expect(row).toContain('未设置')
    }
  })

  it('keeps Linux-only unset pane bindings documented', () => {
    const linuxUnset = getKeybindingDefinitions().filter(
      definition => definition.platformKeys?.linux === null && definition.key,
    )
    expect(linuxUnset.length).toBeGreaterThan(0)

    for (const definition of linuxUnset) {
      const row = rows.find((line: string) => line.includes(`\`${definition.action}\``))
      expect(row, `missing row for ${definition.action}`).toBeTruthy()
      expect(row).toContain('未设置')
    }
  })
})
