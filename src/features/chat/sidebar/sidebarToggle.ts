export const SIDEBAR_TRANSITION_MS = 300

/**
 * 侧栏展开/收起过渡期间通知其他布局消费者（如编辑器拖拽层）暂停测量，
 * 避免过渡动画中的宽度变化被当成用户拖拽。
 */
export function dispatchSidebarResizePause(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('panel-resize-start'))
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent('panel-resize-end'))
  }, SIDEBAR_TRANSITION_MS + 50)
}
