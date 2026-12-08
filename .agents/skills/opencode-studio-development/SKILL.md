---
name: opencode-studio-development
description: 开发和维护 OpenCode Studio 本项目时使用。涵盖 React、TypeScript、Vite、Tailwind、Tauri、Rust、OpenCode v2 SDK 接线，以及自有 UI 组件、主题和交互一致性。新增或修改页面、下拉框、弹窗、表单、设置项、面板、消息 UI 时必须参考；禁止使用系统默认控件外观或原生下拉弹层。
---

# OpenCode Studio 开发

## 必须先读

1. 仓库根目录 `AGENTS.md`：常驻约束和验证命令。
2. 本 skill 的 `references/technology.md`：技术栈、目录、状态与 API 接线。
3. 涉及 UI 时必须读取 `references/ui-patterns.md`，再阅读其中列出的对应组件源码和测试，不能只凭印象写样式。

`references/` 相对本 skill 目录；参考中的 `src/`、`docs/`、配置文件和命令均相对仓库根目录。版本以 `package.json`、锁文件和当前代码为准，不顺带升级依赖。

## 实现顺序

1. 明确需求、验收条件、Web / Tauri / 移动端影响，定位所属 feature 和现有相似实现。
2. 列出要复用的组件、hook、store、API 和翻译 namespace；已有基础组件能解决时不重新造一个。
3. 数据逻辑与视图分离：业务放对应 feature / hooks，跨页面状态沿用外部 store，API 统一走 SDK 层。不要引入新状态库或 UI 库替代现有体系。
4. UI 使用主题 token 和字号变量，保留键盘、焦点、触摸、禁用、加载、空态、失败态；复杂交互不要只实现点击 happy path。
5. bug 尽量先写回归测试，新增交互覆盖打开、关闭、选择、焦点、键盘和异步失败。修改共享组件要同时检查调用方。
6. 定向验证后执行适用全量检查；最终报告实际检查与未验证平台。GitHub 分支 / PR / CI / 发布流程使用 `github-workflow`。

## UI 硬性规则

- 不使用原生 `<select>` / `<datalist>`、浏览器 `alert` / `confirm` / `prompt` 或原生 `<dialog>` 代替项目交互；不能仅给 `<select>` 换 CSS 后继续使用系统下拉弹层。
- `<button>`、`<input>`、`<textarea>` 是语义基础，不禁止这些 HTML 元素；可见外观与状态必须由项目样式控制。滑块必须 `appearance-none` 并绘制跨引擎 thumb / track。checkbox 不采用系统默认勾选外观。
- 原生文件选择只允许作为隐藏文件 input / 已有平台服务背后的系统能力；页面可见入口必须是项目按钮。文件、剪贴板等系统能力不是通用 UI 控件替代品。
- 首选 `src/components/ui/`，设置页使用 `SettingsUI.tsx` 原语，工具页沿用 `ToolControls.tsx` 中适用的自有控件；具体限制和旧实现例外见 UI 参考。
- 不因为旧页面有原生 checkbox、硬编码颜色 / 文案或不完整键盘处理，就把它们作为新增控件规范。本次需求未授权时不顺带重写这些旧页面。
- 尚无可复用组件的交互，应基于现有视觉原语实现并补测试；跨 feature 确有复用需求才提升到 `src/components/ui/`，不要凭空声称已有 Select / Checkbox / Tooltip 等组件。

## 交付检查

- [ ] 复用了对应 UI 原语，未引入系统默认外观或新 UI 库。
- [ ] 颜色、字号、玻璃外观、窄屏布局与现有页面一致。
- [ ] 键盘、ARIA、焦点恢复、外部点击、触摸不误触、退出后不可交互已考虑。
- [ ] server / session 作用域、SDK reject、Tauri HTTP 与异步清理正确。
- [ ] 可见文案使用 i18n，回归 / 交互测试及适用检查已执行或说明限制。
