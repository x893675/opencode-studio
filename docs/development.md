# 开发、验证与发版

## 工具链与入口

- Node 22.22.0、pnpm 10.34.9；`package.json#packageManager` 固定包管理器版本，`pnpm-lock.yaml` 是唯一前端锁文件。
- `corepack enable` 后执行 `pnpm install --frozen-lockfile`。修改依赖时用 pnpm 更新锁文件并一起提交。
- `@opencode/client` 固定为 2.0.21，与迁移前已提交锁文件一致。不要因包管理器迁移顺便升级 SDK；较新版本已改变消息/事件字段，升级需要单独适配。
- Markdown 解析器 marked、React Hooks ESLint 插件和 jest-dom 同样保留迁移前的 18.0.5 / 7.0.1 / 6.9.1，避免把解析行为、新 lint 规则和测试工具的破坏性更新混入此次迁移。
- `pnpm run dev` 启动 Vite，另一个终端运行 OpenCode v2 的 `opencode serve`。若直连后端，允许 `http://localhost:5173` 的 CORS 并填写服务端凭据；也可在连接界面使用同源 `/api` 入口走 Vite 代理。
- `src/main.tsx` 初始化服务器、SDK 和 SSE；`src/App.tsx` 组装界面。普通浏览器不启动本地后端，Tauri 桌面端有独立的本地服务管理。

## 验证

```bash
pnpm run validate
pnpm run test:run src/store/updateStore.test.ts
pnpm run test:run src/api/sdk.test.ts -t '测试名称'
pnpm exec eslint src/store/updateStore.ts
pnpm exec prettier README.md docs/development.md --check
```

`validate` 依次执行 typecheck → lint → test:run → build；`pnpm test` 是 watch 模式。格式检查独立用 `pnpm run format:check`，或 `pnpm run check` 加上 lint、测试和构建。不要用仓库级 `format` 无意格式化全部历史文档。

Vitest 使用 jsdom，polyfill 和 i18n 初始化见 `src/test/setup.ts`。普通单测无需真实后端；`src/test/*.live.test.ts` 默认跳过，需按各文件说明配置真实服务和 `VITE_OPENCODE_LIVE_E2E=1`，可能创建实际会话，不作为常规 CI 验证。

## 原生与路由服务

```bash
pnpm run tauri dev
pnpm run tauri build
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo check --locked --manifest-path src-router/Cargo.toml
```

Tauri 自动调用前端 dev/build hooks，不要另起第二个占用 5173 的 Vite 服务。Linux 原生依赖见 `.github/workflows/release.yml`。Rust 壳和路由服务是独立 crate；路由 Docker 构建使用 Rust 1.94，CI 使用 stable，根目录旧的 Rust 1.85 声明不能保证所有依赖兼容。

Android 本地开发需自行配置 SDK、NDK、Java 路径；`scripts/dev-android.sh` 中的路径只是上游环境示例，不可直接作为新机器配置。应用产品名为 OpenCode Studio，identifier 为 `com.opencode.studio`；这是新的安装身份，不覆盖上游应用，也不迁移旧应用数据。设置备份仅接受当前应用标识，不兼容旧版备份。

## 生成资源与翻译

- `public/material-icons/` 在 postinstall 生成；修改 `src/utils/materialIcons.ts` 后执行 `node scripts/copy-material-icons.mjs`。Docker 安装阶段跳过 hooks，在源码复制后显式生成。
- 翻译从 `src/locales/{lang}/{namespace}.json` 自动加载，英文为 fallback。`node scripts/i18n-key-audit.mjs` 是辅助报告，不是严格的 namespace 校验。

## 发版

```bash
pnpm run release:prepare 0.7.31
```

需要干净工作区，包括未跟踪文件；默认先执行完整验证，然后同步 `package.json`、Tauri manifest、Cargo.lock 的本地 package 版本和根目录 changelog。pnpm 锁文件不记录根 package 版本，纯版本号更新无需改写锁文件。脚本不自动提交、打 tag 或推送。

按脚本提示提交并推送 `v*` tag 后触发自有 Release 和三个镜像构建；签名及仓库设置见 [GitHub Actions 配置](./github-actions.md)。
