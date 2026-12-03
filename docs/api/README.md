# API 快照

`openapi.json` 与 `openapi.formatted.json` 是原仓库保留的 OpenAPI 快照，原始 `info.version` 为 `0.0.3`，包含 v1 路径；它们不是当前 v2 客户端的 codegen 输入。

请勿根据这些快照恢复已移除的 v1 API。当前请求与类型以 `src/api/`、`src/types/api/` 及 pnpm 锁定的 `@opencode/client` 为准。历史 v2 类型提取与迁移审计在 `../archive/`。
