# GitHub 开发工作流

本仓库使用 `AGENTS.md` 作为 agent 的常驻项目指引，使用 `.agents/skills/<id>/SKILL.md` 按需加载开发流程。skills 随 Git 版本控制，与代码一起评审和更新。标准文件名是 `AGENTS.md`，不另建 `AGENT.md`，避免两份指引漂移。

这些 skills 是 agent 操作指南，不是 GitHub Actions，也不会自动执行远端操作或改变分支保护。现有 CI 与发布配置见 [GitHub Actions](github-actions.md)。

## 使用入口

| 场景                          | Skill                         | 示例请求                                                                |
| ----------------------------- | ----------------------------- | ----------------------------------------------------------------------- |
| 开发需求 / 修复 Issue / 提 PR | `github-workflow`             | “使用 github-workflow，从最新 main 切分支修复 Issue #123，先不要提交。” |
| 只读 PR 评审                  | `github-workflow`             | “使用 github-workflow 评审 PR #123，只输出意见，不回贴。”               |
| CI 排障                       | `github-workflow`             | “使用 github-workflow 分析这个 Actions run 的失败，先给根因。”          |
| 版本准备 / 发布               | `github-workflow`             | “使用 github-workflow 准备版本 X.Y.Z，暂不打 tag。”                     |
| 项目实现 / UI 开发            | `opencode-studio-development` | “使用 opencode-studio-development 新增设置项，沿用自有菜单与表单交互。” |

OpenCode 自动发现项目 `.agents/skills/`，无需新增 `opencode.json`。修改 `SKILL.md` 后支持实时重载，必要时使用 `/reload`；目录名就是 skill ID。其他工具应确认其 skill 发现规则，避免维护重复副本。

## Skill 结构

```text
.agents/skills/
├── github-workflow/
│   ├── SKILL.md
│   └── references/
│       ├── development.md
│       ├── pr-review.md
│       ├── ci-triage.md
│       └── release.md
└── opencode-studio-development/
    ├── SKILL.md
    └── references/
        ├── technology.md
        └── ui-patterns.md
```

只有两个 skill 入口：GitHub 流程合并在 `github-workflow`，按任务读取参考；项目开发集中在 `opencode-studio-development`。UI 参考列出组件源码、适用场景、写法和交互责任，包括按钮、菜单、搜索选择器、弹窗、输入、开关、勾选、分段、滑块、设置分组、Tabs、滚动、面板、动画、复制、反馈和附件。没有公共组件的类型会明确说明，不虚构可复用 API。

系统默认控件外观和原生下拉弹层禁止用于新增 UI；语义 input / button 可以保留并自定义外观。文件选择是隐藏输入 / 平台服务背后的系统能力例外。旧页面存在的原生 checkbox 等不一致项不是新规范，本次 skills 初始化不顺带改业务代码。

## 默认开发顺序

1. 检查工作区和远端，读取 Issue / 需求与代码，确认验收条件。
2. fetch 最新 `origin/main`，建立独立任务分支；已有工作需保护或隔离。
3. 最小范围实现、补充回归测试和必要文档。
4. 检查 diff，执行与改动范围匹配的验证，记录失败及未验证项。
5. 经授权提交和 `git push -u origin <branch>`，创建以 main 为 base 的 PR。
6. 关注对应 commit 的 CI 和评审；合并及正式发布分别取得授权。

GitHub CLI 使用 `gh`，操作前确认 `gh auth status` 和仓库；建议远端命令始终带 `--repo <owner/repo>`。本仓库当前为 `x893675/opencode-studio`，迁仓时以实际 remote 为准。不要输出 token 或要求用户在聊天中提供秘密。

## 验证矩阵

| 改动                 | 最低适用检查                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| 仅 Markdown / skills | `git diff --check` 和 `pnpm exec prettier <changed-files> --check`                                  |
| 前端业务代码         | 定向 `pnpm run test:run <test-file>`、`pnpm run validate` 和改动文件格式检查                        |
| Tauri 原生代码       | `cargo check --locked --manifest-path src-tauri/Cargo.toml`；涉及前端时追加前端检查                 |
| Rust router          | `cargo check --locked --manifest-path src-router/Cargo.toml`，使用该 crate 支持的工具链             |
| CI / Docker / 部署   | 检查 workflow 接线、权限、paths、COPY 和 Compose 路径，执行涉及组件验证；实际云端构建与部署另行验收 |
| 版本准备             | `pnpm run release:prepare <version>`、版本 diff / changelog 检查，以及适用组件检查                  |

安装依赖统一 `pnpm install --frozen-lockfile`。`pnpm run validate` 不包含格式检查，也不包含 Rust 检查；`validate.yml` 另行检查 router。文档检查不等于全套测试，CI 通过也不等于平台安装和部署验收。

## PR 正文建议

```markdown
## 背景

Refs #<issue-number>

## 变更

- 实际实现与影响范围

## 验证

- [x] 已执行且通过的具体命令
- [ ] 尚未执行的检查及原因

## 风险与未验证项

- 兼容性、部署、平台或其他限制
```

只有完整解决 Issue 时才把 `Refs` 改成 `Closes`。创建前检查重复 PR；评审默认不回贴、不 approve、不修改代码。提交、push、远端评审、merge、关闭 Issue、操作 CI、设置和发布都需要对应授权，不将整个流程视为一次默认授权。
