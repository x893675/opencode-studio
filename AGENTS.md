# 仓库工作指引

## 开发与验证

- 统一使用 pnpm，不使用 npm/npx；`packageManager` 固定 pnpm 10.34.9，安装用 `pnpm install --frozen-lockfile`。Node 版本见 `.tool-versions`（22.22.0）。`@opencode/client` 固定为 2.4.4，消息 / 工具 / 推理 / 压缩等片段的状态字段统一为 `native`（不再有 `providerState`/`state`/`resultState`），升级需单独适配。
- `pnpm run dev` 启动 Vite；实际后端需另行运行 OpenCode **v2** 的 `opencode serve`（默认 `127.0.0.1:4096`）。前端默认 API 地址见 `src/constants/api.ts`，不要假定所有请求都经过 Vite 代理。
- `pnpm run validate` 依次执行 typecheck → lint → test:run → build；格式另外用 `pnpm run format:check`。CI 的 `.github/workflows/validate.yml` 还检查独立 Rust router。
- 单测用 `pnpm run test:run src/api/sdk.test.ts`，可追加 `-t '测试名称'`；`pnpm test` 默认是 watch 模式。Vitest 使用 jsdom，DOM/storage polyfill 和 i18n 初始化在 `src/test/setup.ts`。
- 定向检查：`pnpm exec eslint src/path/to/file.ts`、`pnpm exec prettier AGENTS.md --check`；类型检查用 `pnpm run typecheck`（项目引用构建，勿用单文件 `tsc` 代替）。
- 原生壳入口为 `pnpm run tauri dev` / `pnpm run tauri build`，会自动启动/构建前端，不要另起第二个 Vite。Rust 检查分别用 `cargo check --locked --manifest-path src-tauri/Cargo.toml` 和 `cargo check --locked --manifest-path src-router/Cargo.toml`；两者是独立 crate，后者 Docker 使用 Rust 1.94，不要把根目录的 1.85 固定版本当成所有 Rust 依赖均可用的保证。

## 关键接线与约束

- 这是第三方 UI，不是 OpenCode 后端源码。`src/main.tsx` 负责启动、服务器变更与 SDK/SSE 重连；`src/App.tsx` 组装 pane；`src-tauri/src/app/mod.rs` 注册原生插件/命令，`src-tauri/src/app/service.rs` 管理本地后端服务。`src-router/src/main.rs` 是 Docker Gateway 内独立的 Rust/Axum 路由服务。
- API 统一经 `src/api/sdk.ts` 的 `@opencode/client/promise` 客户端：直接返回数据，失败 reject，没有 v1 的 `{ data, error }` 包装。该层处理服务器、Basic Auth、超时和 Tauri HTTP；不要在业务代码里绕过它另建客户端。
- Tauri 请求必须等待 `plugin-http` 加载，不能回退到 WebView 原生 fetch（会触发 CORS）。SSE 接线在 `src/api/events.ts` → `src/hooks/useGlobalEvents.ts` → stores。
- 内部 pane/消息/子会话键为 `${serverId}::${sessionId}`，使用 `src/utils/sessionKey.ts` 的 helper；发 API 前解析出原始 ID 与目标服务器。传入 messageStore 的事件 `data.sessionID` 必须先作用域化，不能拿信封上的原始 ID 直接落库；切换 active server 不应清空其他服务器 pane 的数据。
- 快捷键默认值一律用 `Leader` 表达（macOS `⌘` / Windows·Linux `Ctrl`），定义表不要写死 `Meta`/`Cmd`；平台差异只允许走 `platformKeys`，匹配以 `KeyboardEvent.code` 为准（`e.key` 在 macOS 上会被 Option/Shift 改写）。Web 端除命令面板（`webEnabled`）外不注册快捷键。
- 消息直接消费 v2 判别联合（`type`、`content`），以 `src/types/api/message.ts`、`src/store/messageStore.ts` 为准；不要重建 v1 `{ info, parts }` 投影。`docs/archive/` 是历史迁移资料，`docs/api/` 的 OpenAPI JSON 也不是当前 codegen 来源。
- 修改 API 路径时区分两层前缀：Vite `/api` 代理保留后端 v2 的 `/api`；Docker 构建设置 `VITE_API_BASE_URL=/api`，Caddy 的 `handle_path /api/*` 则剥离部署前缀。不要机械地统一 rewrite 行为；SSE 反代必须保留 `flush_interval -1`。
- Shiki 的加载/预打包策略在 `vite.config.ts`，高亮运行于 `src/workers/shikiWorker.ts`；不要随意把 worker 依赖加入 `optimizeDeps.include`，会引发重优化后的 chunk URL 失效或昂贵的全量预打包。

## 资源、部署与发版

- `public/material-icons/` 由 postinstall 根据 `src/utils/materialIcons.ts` 生成，不直接编辑；修改图标映射或跳过安装脚本后执行 `node scripts/copy-material-icons.mjs`。
- 翻译按 `src/locales/{lang}/{namespace}.json` 自动加载，英文为 fallback；新增 namespace 要有英文文件。`node scripts/i18n-key-audit.mjs` 可检查静态引用的中文缺键，但只输出报告，且不能严格校验 namespace。
- Dockerfile 按服务放在 `docker/{frontend,backend,gateway}/`，构建 context 保持仓库根目录。Compose 从根目录执行 `docker compose --project-directory . --env-file .env -f docker/compose/compose.yml ...`；源码构建再追加 `-f docker/compose/compose.build.yml`，否则使用自有 GHCR 预构建镜像。移动文件需同时更新 workflow 的 `paths` / `file`、Docker `COPY`、Compose 和文档。
- 保留旧部署的 Compose project name 与挂载路径，必要时用 `-p` 指定。`compose.host.yml` 会为 backend 开放 privileged、Docker socket 和宿主机根目录，仅在明确需要时启用；gateway 默认也挂载 Docker socket，`:ro` 不代表 API 只读。
- Pages 从 main 部署，base 由 `actions/configure-pages` 提供；子路径资源应尊重 Vite base。Release 和镜像发布均依赖可复用验证。Android 默认跳过，需签名 Secrets 和 `ENABLE_ANDROID_RELEASE=true`；后端每日重建已关闭。GitHub 外部设置见 `docs/github-actions.md`。
- 发版用 `pnpm run release:prepare <version>`：要求干净工作区（含未跟踪文件），先验证，再同步前端/Tauri manifest、Cargo.lock 本地 package 版本和 changelog；pnpm 锁文件不记录根 package 版本。不会自动 commit/tag/push。应用产品名为 OpenCode Studio，identifier 为 `com.opencode.studio`；不保留旧安装身份或旧设置备份兼容。
