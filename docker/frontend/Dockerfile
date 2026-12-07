# ============================================
# OpenCode WebUI - Frontend
# ============================================
# 纯前端静态文件 + Caddy 反向代理 API

# ---- Stage 1: 构建前端 ----
# 前端产物是静态文件，和目标 CPU 架构无关。
# 多架构镜像构建时让 Node builder 始终跑在构建机原生平台，避免 arm64 通过 QEMU 重跑 pnpm/vite 构建。
FROM --platform=$BUILDPLATFORM node:22.22.0-alpine AS builder

ARG NPM_REGISTRY=https://registry.npmjs.org/
ARG NPM_REGISTRY_FALLBACK=https://registry.npmmirror.com/

WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable
RUN set -eux; \
    pnpm config set registry "${NPM_REGISTRY}"; \
    pnpm config set fetch-retries 5; \
    pnpm config set fetch-retry-factor 2; \
    pnpm config set fetch-retry-mintimeout 10000; \
    pnpm config set fetch-retry-maxtimeout 120000; \
    if pnpm install --frozen-lockfile --ignore-scripts; then \
      exit 0; \
    fi; \
    echo "pnpm install failed on ${NPM_REGISTRY}, retrying with ${NPM_REGISTRY_FALLBACK}"; \
    pnpm config set registry "${NPM_REGISTRY_FALLBACK}"; \
    pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN node scripts/copy-material-icons.mjs
ENV VITE_API_BASE_URL=/api
ARG BUILD_COMMIT_SHA
ARG BUILD_REF_TYPE
ARG BUILD_REF_NAME
ENV BUILD_COMMIT_SHA=$BUILD_COMMIT_SHA BUILD_REF_TYPE=$BUILD_REF_TYPE BUILD_REF_NAME=$BUILD_REF_NAME
RUN pnpm run build

# ---- Stage 2: Caddy 运行时 ----
FROM caddy:2-alpine

# 前端静态文件
COPY --from=builder /app/dist /srv

# Caddy 配置（默认 + standalone）
COPY docker/frontend/Caddyfile /etc/caddy/Caddyfile
COPY docker/frontend/Caddyfile.standalone /etc/caddy/Caddyfile.standalone

EXPOSE 3000

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile"]
