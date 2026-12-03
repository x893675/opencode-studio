# OpenCode Studio

[中文](./README.md) | English

An independently maintained fork of [lehhair/OpenCodeUI](https://github.com/lehhair/OpenCodeUI), providing a third-party Web and Tauri frontend for [OpenCode](https://github.com/anomalyco/opencode). Original attribution and the GPL-3.0 license are retained.

Features include streaming chat, Markdown and syntax highlighting, terminal access, file/diff views, multi-server panes, themes, PWA support and native clients. The OpenCode backend is not part of this repository; an OpenCode **v2** server is required.

## Development

Use Node 22.22.0 and pnpm 10.34.9, as declared in `.tool-versions` and `package.json`.

```bash
git clone https://github.com/x893675/opencode-studio.git
cd opencode-studio
corepack enable
pnpm install --frozen-lockfile
pnpm run dev
```

Run `opencode serve` in another terminal. The frontend defaults to `http://localhost:5173` and the backend to `http://127.0.0.1:4096`. Enter the server credentials in the connection UI; direct cross-origin connections require the frontend origin to be allowed.

```bash
pnpm run validate
pnpm run tauri dev
```

## Documentation and Deployment

Detailed documentation is currently maintained in Chinese:

- [Development, tests and releases](./docs/development.md)
- [Docker deployment and security](./docs/deployment.md)
- [GitHub Actions, Pages, GHCR and signing](./docs/github-actions.md)
- [Documentation index and historical references](./docs/README.md)
- [Release downloads](https://github.com/x893675/opencode-studio/releases)

Dockerfiles live in `docker/{frontend,backend,gateway}/`; Compose files live in `docker/compose/`. Run from the repository root:

```bash
cp .env.example .env
# Configure credentials, workspace and services in .env
docker compose --project-directory . --env-file .env \
  -f docker/compose/compose.yml up -d
```

Images must first be published to this repository's GHCR namespace with suitable package visibility. Until then, use the local-build override described in the deployment guide.

## Boundaries and License

`src/` contains the React/Vite frontend; `src-tauri/` contains native integrations and local-service management; `src-router/` is the Rust/Axum preview router. Historical migration documents are archived and are not current development contracts.

The native product name `OpenCode` and application identifier remain unchanged for now. See [LICENSE](./LICENSE) for GPL-3.0-only terms; upstream author information and historical changelogs are retained.
