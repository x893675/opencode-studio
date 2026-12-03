# OpenCode Studio

中文 | [English](./README_EN.md)

基于 [lehhair/OpenCodeUI](https://github.com/lehhair/OpenCodeUI) 的独立维护版本，为 [OpenCode](https://github.com/anomalyco/opencode) 提供第三方 Web、桌面和移动端界面。上游作者署名和 GPL-3.0 许可证保留。

主要功能：流式聊天、Markdown/代码高亮、内置终端、文件与 Diff、多服务器分屏、主题、PWA 和 Tauri 原生客户端。本项目不包含 OpenCode 后端源码，需要连接 OpenCode **v2** 服务。

## 本地开发

使用 Node 22.22.0 和 pnpm 10.34.9（版本声明见 `.tool-versions`、`package.json`）。

```bash
git clone https://github.com/x893675/opencode-studio.git
cd opencode-studio
corepack enable
pnpm install --frozen-lockfile
pnpm run dev
```

另一个终端运行 `opencode serve`。前端默认在 `http://localhost:5173`，后端默认在 `http://127.0.0.1:4096`；在连接界面填写服务端凭据，跨域直连需允许前端 origin。

```bash
pnpm run validate       # 类型检查 → lint → 单测 → 生产构建
pnpm run tauri dev     # 原生客户端开发，需要 Rust 和系统依赖
```

## 部署与文档

- [开发、测试和发版](./docs/development.md)
- [Docker 部署、路径约定与安全配置](./docs/deployment.md)
- [GitHub Actions、Pages、GHCR 与签名配置](./docs/github-actions.md)
- [文档索引与历史 API 快照](./docs/README.md)
- [Release 下载](https://github.com/x893675/opencode-studio/releases)
- [贡献时的仓库指引](./AGENTS.md)

Dockerfile 按服务放在 `docker/{frontend,backend,gateway}/`，Compose 配置在 `docker/compose/`。从仓库根目录执行：

```bash
cp .env.example .env
# 编辑 .env，填写凭据、工作目录和服务配置
docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.yml up -d
```

此命令使用本仓库的 GHCR 镜像，需先成功发布镜像并配置包的可见性。首次发布前可按部署文档使用本地构建 override。

## 项目边界

- `src/`：React 19 + TypeScript + Vite 8 + Tailwind CSS v4 前端。
- `src-tauri/`：桌面/Android 原生壳、本地服务管理及原生桥接。
- `src-router/`：Gateway 内运行的 Rust/Axum 动态预览路由服务。
- `docs/archive/`：上游历史迁移资料，不作为当前开发契约。

原生应用的产品名 `OpenCode` 和 identifier 暂时保持上游值；独立维护不代表已更换安装身份。部分 UI 设计参考 Claude。

## 许可证与来源

[GPL-3.0-only](./LICENSE)。本项目基于上游 OpenCodeUI，保留历史 changelog 和作者信息。项目仍在发展中，请自行评估部署和使用风险。
