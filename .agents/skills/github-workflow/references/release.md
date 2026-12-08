# GitHub 发版

## 准备

1. 阅读 `AGENTS.md`、`docs/github-actions.md`、`scripts/prepare-release.mjs`、`scripts/bump-version.mjs` 及 `.github/workflows/release.yml` 和 `docker-*.yml`。
2. 确认目标仓库、版本号、发布范围和授权阶段：仅准备文件、创建版本 PR，还是推 tag 正式发布。未明确版本时先询问，不自行选版本。
3. 检查 `git status --short --branch`、最新 `origin/main`、当前版本、已有 tag 和 Release。工作区必须干净（含未跟踪文件）；不能为了发版自动清理他人改动。
4. 汇总自上次版本以来的变更、兼容性风险和未解决问题。确认所选版本 tag 不存在于本地或远端；GitHub 认证失败请用户登录。

## 版本文件

- 从最新 main 建立版本准备分支，运行 `pnpm run release:prepare <version>`；不默认传 `--skip-validate`。
- 检查前端 / Tauri manifest、Cargo.lock 本地 package 版本和 changelog 同步；pnpm 锁文件不记录根 package 版本，不制造无关锁文件更新。
- 检查脚本产生的 diff、changelog 准确性和定向格式；发布前仍需适用的 router / 原生检查，不能把脚本的前端验证说成所有平台验收。
- 提交、push 和创建版本 PR 必须有授权，遵循同目录 `development.md`。准备脚本本身不会 commit / tag / push；不要直接照抄脚本提示中的 `git add -A` 纳入无关文件。

## 正式发布（仅明确授权后）

1. 版本 PR 合并后重新 fetch，核对目标 commit 的版本文件和 required checks。不得自动合并 PR，也不能把未合并的开发分支当成 main 的正式版本。
2. 再次确认 tag 不存在并核对目标 SHA，在明确的 commit 上创建 `v<version>` tag，显式 `git push origin v<version>`。不要强推或移动已发布 tag。
3. tag 会触发桌面 Release 与镜像 workflow；观察对应 SHA 的 run 和发布产物，使用 `gh run list` / `gh run view`、`gh release view v<version> --repo <owner/repo>` 验收。不要另建重复 Release 或擅自重跑发布 job。
4. 桌面包、GHCR、Pages 分别验收；版本 tag 不自动更新 latest，latest 只跟随默认分支。Android 默认关闭，不承诺 APK；未配置签名 / 公证时不声称安装包已签名。
5. 失败时保留证据，不删除 Release / tag 或回滚远端；先给出修复方案并请求对应授权。

输出版本、目标 SHA、PR / tag / Release 链接、实际检查和产物状态。未推 tag 时明确“仅完成版本准备，尚未发布”。
