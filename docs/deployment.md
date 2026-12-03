# Docker 部署

## 目录与路径约定

Dockerfile、配置和入口脚本按服务放在 `docker/frontend/`、`docker/backend/`、`docker/gateway/`；Compose 文件在 `docker/compose/`。Docker 构建 context 保持为仓库根目录，Dockerfile 中的 `COPY` 按 context 而非 Dockerfile 所在目录解析。

所有下面的命令都从仓库根目录执行，显式使用 `--project-directory . --env-file .env`。这使 `WORKSPACE=./workspace` 和 build context 仍指向根目录，避免移动 Compose 后意外挂载到 `docker/compose/workspace`。

```bash
cp .env.example .env
```

编辑 `.env`，至少配置使用的 Provider 凭据、工作目录及服务密码。不要提交 `.env`；Docker context 已排除环境文件。

## 使用自有预构建镜像

```bash
docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.yml config
docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.yml up -d
```

三个镜像为 `ghcr.io/x893675/opencode-studio-{frontend,backend,gateway}`。默认 `IMAGE_TAG=latest` 跟随 main 构建；tag 发布提供 `v0.7.31` 和 `0.7.31` 等版本标签，生产部署优先使用明确版本。镜像必须已成功发布，公开部署需将 GHCR 包设为公开，私有包则需先认证拉取。

## 本地源码构建

首次发布前，或验证镜像修改时使用：

```bash
docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.yml \
  -f docker/compose/compose.build.yml config
docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.yml \
  -f docker/compose/compose.build.yml up -d --build
```

build override 替换为本地镜像，不拉取上游镜像。后端安装的 OpenCode 版本由当前官方更新清单决定；`OPENCODE_VERSION` 可校验预期版本，但它不是任意历史版本下载器。后端每日自动重建已关闭，更新需明确触发构建。

## 已有后端：仅部署前端

```bash
BACKEND_URL=host.docker.internal:4096 PORT=3000 \
  docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.standalone.yml up -d
```

`BACKEND_URL` 不带协议前缀。访问 `http://localhost:3000`，在连接界面使用同源 `/api` 及后端凭据。

## 端口、反代与持久化

| 入口             | 用途                         |
| ---------------- | ---------------------------- |
| `127.0.0.1:6658` | Gateway：前端、API、路由面板 |
| `127.0.0.1:6659` | 开发服务预览，建议独立域名   |
| 内部 `4096`      | OpenCode 后端                |
| 内部 `7070`      | Rust 动态路由服务            |

主部署仅绑定宿主机 loopback。公网访问应通过带 HTTPS 的反代，参考 [Nginx 示例](../docker/host/nginx.conf.example)，并配置密码。SSE 禁止缓冲，Caddy 需保留 `flush_interval -1`。

Vite 代理保留后端 v2 的 `/api` 路径；Docker 前端额外配置部署前缀 `VITE_API_BASE_URL=/api`，Caddy `handle_path` 剥离的是外层部署前缀。不要根据旧 v1 示例把两种代理行为机械统一。

`opencode-home` 卷保存后端 `/root`，`opencode-router-data` 保存路由状态；工作区为 bind mount。容器名、网络名和卷的逻辑名称保留原配置。已有部署迁移时还需保留原 Compose project name：必要时追加 `-p <原项目名>`，不要执行 `down -v`。迁移前后比较 `config` 输出的挂载和实际卷名称。

Gateway 为扫描后端容器，默认仍挂载宿主机 Docker socket；`:ro` 不代表 Docker API 只读，需按高权限服务评估。backend 的额外宿主机能力单独由 `compose.host.yml` 开启：

```bash
docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.yml \
  -f docker/compose/compose.host.yml up -d
```

这个 override 开启 privileged、Docker socket 和宿主机根目录挂载，仅在明确需要时使用。`OPENCODE_PASSWORD` 为首选密码变量，`OPENCODE_SERVER_PASSWORD` 为兼容变量；两者都设置时使用前者，用户名为 `opencode`。

## 不 clone 源码的部署

可只下载运行配置，但仍保持下面的布局；本地源码构建需要完整仓库。

```bash
mkdir -p opencode-studio/docker/compose
cd opencode-studio
curl -fsSL https://raw.githubusercontent.com/x893675/opencode-studio/main/.env.example -o .env.example
curl -fsSL https://raw.githubusercontent.com/x893675/opencode-studio/main/docker/compose/compose.yml -o docker/compose/compose.yml
cp .env.example .env
# 编辑 .env 后，使用本页的 --project-directory . --env-file .env 命令启动。
```

额外 override 同样下载到 `docker/compose/`，不要改成与主文件不同的项目基目录。
