# GitHub PR 评审

1. 阅读根目录 `AGENTS.md`，确认 PR URL 或 `<owner/repo>` 与编号。检查 `gh auth status`；认证由用户完成。
2. 获取概览：`gh pr view <number> --repo <owner/repo> --json title,body,baseRefName,headRefName,headRefOid,files,commits`；读取 `gh pr diff <number> --repo <owner/repo>` 和 `gh pr checks <number> --repo <owner/repo>`。需要评论时另用 `gh pr view <number> --repo <owner/repo> --comments`。
3. 阅读变更涉及的完整实现、调用方和测试，不只看 diff。不能把当前本地分支假定为 PR head；需要本地检出或测试时先确认工作区干净并隔离到 worktree。没有拿到准确版本时说明限制，不给虚假行号。
4. 优先检查可证明的问题：行为错误、竞态、跨服务器串数据、Tauri / Web 差异、API 判别联合、认证或敏感信息、破坏部署路径与构建。检查回归测试是否覆盖关键分支；风格偏好不作为阻塞问题。
5. 对每条发现提供严重程度、`path:line`、触发条件、影响和建议；区分已确认缺陷与待验证疑问。CI 通过不代表没有 bug，CI 未完成也不直接证明实现有错。
6. 输出中文 Markdown：结论、按严重程度排序的发现、验证与局限。若无发现，明确“未发现可确认的阻塞问题”，列出仍未验证的范围。

默认只读：不修改实现、不提交评论、不 approve / request changes、不合并。用户明确要求回贴时先核对评论正文和 PR head 是否仍与评审版本一致，再使用 `gh pr review` 对应选项发布并核实结果。
