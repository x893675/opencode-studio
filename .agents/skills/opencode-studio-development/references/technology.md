# 技术栈与实现边界

这是第三方 OpenCode UI，不是后端源码。以下为当前仓库结构，依赖精确版本和脚本以根目录配置为准。

## 技术栈

| 层            | 当前技术                                                           | 开发要求                                                                  |
| ------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 前端          | React 19、TypeScript 5.9、Vite 8、ES modules                       | 函数组件与 hooks，沿用现有类型，不引入 v1 消息投影                        |
| 样式          | Tailwind CSS 4、CSS variables、`clsx`                              | `src/index.css` 的 `@theme` 和字号变量，玻璃外观见 `src/styles/glass.css` |
| 图标          | `lucide-react` + 项目 `Icons.tsx` 包装                             | 项目入口提供默认尺寸与 aria-hidden，文件图标沿用 material icon 映射       |
| 状态          | 自有外部 store、`useSyncExternalStore`、局部 React state / context | 不是 Zustand / Redux；稳定 subscribe / snapshot，避免无关会话全量重渲染   |
| 后端客户端    | `@opencode/client` 2.4.4 的 promise API、SSE                       | 经 `src/api/sdk.ts`；直接返回数据，失败 reject，片段状态为 `native`       |
| 桌面 / 移动壳 | Tauri 2、Rust、平台插件                                            | HTTP、文件、通知等平台能力沿用已有包装，不绕过插件等待逻辑                |
| 网关          | 独立 Rust / Axum router、Caddy、Docker Compose                     | `src-router` 与 `src-tauri` 是不同 crate / 工具链边界                     |
| 内容渲染      | CodeMirror 6、Shiki worker、marked、KaTeX、Mermaid、DOMPurify      | 复用 renderer / worker / 安全沙箱，不在新组件自行渲染不可信 HTML          |
| 终端 / 列表   | xterm、`@tanstack/react-virtual` 与自有滚动 hooks                  | 复用会话面板、PTY 生命周期与虚拟滚动，不为流式消息建立第二套滚动管理      |
| 测试          | Vitest、jsdom、Testing Library、ESLint、Prettier                   | 就近 `.test.ts(x)`，公共初始化见 `src/test/setup.ts`                      |
| 工具链        | Node 22.22.0、pnpm 10.34.9                                         | 只用 pnpm，安装 `pnpm install --frozen-lockfile`                          |

## 目录与责任

- `src/main.tsx`：启动、服务器切换、SDK / SSE 重连；`src/App.tsx`：pane 组装。
- `src/api/`、`src/types/api/`：客户端入口、事件、当前 API / 消息类型。
- `src/features/`：chat、message、settings、sessions、tools 等业务视图和逻辑。功能专用组件留在对应 feature。
- `src/components/ui/`：通用视觉 / 交互基础；`src/components/`：代码、Markdown、文件、终端与面板等共享视图。
- `src/hooks/`：请求 / 生命周期 / 输入能力 / 滚动等可复用 hooks；`src/store/`：外部状态与订阅。
- `src/utils/`：session key、平台键、剪贴板、资源映射等工具；`src/lib/`、`src/workers/`：高亮、解析和自绘滚动基础设施。
- `src/locales/{lang}/{namespace}.json`：自动加载翻译，英文 fallback；新 namespace 必须有英文文件。
- `src/themes/`、`src/store/themeStore.ts`、`src/index.css`：主题解析、设置和样式 token。
- `src-tauri/src/app/`：插件 / 命令和后端服务管理；`src-router/src/main.rs`：独立路由服务。
- `.github/workflows/`、`docker/`：CI / 打包 / 部署；`docs/archive/` 是历史资料，不作为当前规范。

## API、状态与性能

1. 发请求统一使用 `src/api/sdk.ts`，不在 feature 里另建 fetch / SDK 客户端。Tauri 必须等 `plugin-http`，不能退回 WebView fetch。
2. SSE 经 `src/api/events.ts` → `useGlobalEvents` → stores。内部 key 为 `${serverId}::${sessionId}`，经 `src/utils/sessionKey.ts` helper；发 API 时解析原始 ID 和目标服务器。
3. 事件落 messageStore 前作用域化 `data.sessionID`，不能直接用原始信封 ID；切换 active server 不清空别的 pane。异步完成也不能误写当前焦点服务器。
4. 消息直接消费 v2 `type` / `content` 判别联合与 `native` 字段；不要重建 `{ info, parts }` 或已废弃状态字段。
5. 全局 store 沿用 subscribe / getSnapshot 模式；快照缓存必须稳定，事件、timer、observer、rAF 在退出 / 卸载时清理。纯派生数据不要无意义 effect → setState 往返。
6. 流式内容避免每帧拼接全文或渲染所有会话。高亮走现有 worker；Shiki 预打包策略在 `vite.config.ts`，不要随意加入 `optimizeDeps.include`。
7. 全局快捷键用 `Leader`、`platformKeys` 和 `KeyboardEvent.code`；Web 端除命令面板允许的键外不注册。控件内部方向键 / Escape 的局部导航与全局快捷键是不同层。

## 开发与验证

- Web：`pnpm run dev`，另启 OpenCode v2 `opencode serve`，默认后端 `127.0.0.1:4096`；实际 API base 见 `src/constants/api.ts`。
- 原生壳：`pnpm run tauri dev` 自动启动前端，不再开第二个 Vite。
- 定向测试：`pnpm run test:run <test-file>`；类型检查：`pnpm run typecheck`；lint / 格式可按文件定向。
- 前端完整检查：`pnpm run validate`；格式单独 `pnpm run format:check` 或改动文件 Prettier 检查。
- Rust：分别 `cargo check --locked --manifest-path src-tauri/Cargo.toml` 与 `cargo check --locked --manifest-path src-router/Cargo.toml`，工具链区别见 `AGENTS.md`。
- 修改部署路径区分 Vite 后端 `/api` 与 Docker 部署 `/api` 前缀；SSE Caddy 反代保留 `flush_interval -1`。
- 文档-only 做格式、diff 与引用检查即可，不声称业务测试通过。UI 的 jsdom 测试不能代替真实布局、触摸、WebView、主题视觉验收，未测的平台须说明。
