# 构建版本

`package.json.version` 是基础发布版本，不随 main 的每次提交改写。

- 本地开发、main、PR 和其他非 tag 构建：`<基础版本>-dev.<7位提交SHA>`。
- GitHub tag 构建：去掉 tag 的 `v` 前缀，例如 `v0.7.31` 显示 `0.7.31`。
- tag 必须与 `package.json`、`src-tauri/tauri.conf.json` 和 `src-tauri/Cargo.toml` 的版本一致，否则构建失败。
- 本地 checkout 即使位于带 tag 的提交上，也默认显示开发版本；不会仅凭提交上的 tag 推断为正式发布。

Vite 将 `scripts/buildVersion.ts` 解析的版本注入 `__APP_VERSION__`，供关于页、设置底部等位置统一展示。关于页更新比较只比较基础版本，不使用 commit SHA 排序；与 GitHub 最新 Release 基础版本相同时不会提示更新。

GitHub Actions 的原生构建读取 `GITHUB_REF_TYPE`、`GITHUB_REF_NAME`、`GITHUB_SHA`。Docker workflow 显式传入对应的 `BUILD_REF_TYPE`、`BUILD_REF_NAME`、`BUILD_COMMIT_SHA`，因为镜像构建上下文不包含 Git 元数据。`BUILD_*` 优先于 `GITHUB_*`。

本地源码构建 Docker 前先设置提交：

```bash
export BUILD_COMMIT_SHA="$(git rev-parse HEAD)"
docker compose --project-directory . --env-file .env -f docker/compose/compose.yml -f docker/compose/compose.build.yml build frontend
```

直接构建镜像：

```bash
docker build --build-arg BUILD_COMMIT_SHA="$(git rev-parse HEAD)" -f docker/frontend/Dockerfile .
```

缺少 Git 的非 tag 构建必须显式提供有效 SHA，否则拒绝构建，避免误标为正式版本。提交标识只说明源码基准提交，不代表本地工作区没有未提交修改。

桌面安装包 manifest 保留基础版本（符合平台安装包版本约束），关于页使用构建展示版本。正式发布仍使用 `pnpm run release:prepare <version>` 同步 manifest，随后提交并打对应 tag；不直接由 tag 改写版本文件。
