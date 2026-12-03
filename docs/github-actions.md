# 自有仓库的 GitHub Actions

## 当前流程

| Workflow       | 触发与用途                                                   |
| -------------- | ------------------------------------------------------------ |
| `build.yml`    | PR、main 推送和手动触发，调用统一验证                        |
| `validate.yml` | 可复用验证：pnpm 前端全套检查和 Rust router 检查             |
| `deploy.yml`   | main 或手动触发，验证通过后部署 Pages                        |
| `docker-*.yml` | main 的相关路径修改、`v*` tag 或手动触发，验证通过后推送镜像 |
| `release.yml`  | `v*` tag，验证通过后构建桌面包并发布 Release                 |

镜像名使用 `${{ github.repository_owner }}/opencode-studio-*`，Compose 则显式指向 `x893675`。未来若再次迁仓，需要同时修改运行配置，不能只改 workflow。

main 构建提供 latest/main/SHA 标签；版本 tag 提供原 tag 和去掉 v 的版本标签。版本发布不自动覆盖 latest，latest 只跟随默认分支。后端定时构建已关闭。每个发布 workflow 调用验证，不能因独立的 Build Validation 尚未完成就直接发布；首次 main 推送会运行多套验证，可后续根据耗时进一步合并。

## 需要在 GitHub Settings 配置

这些设置不在 git 文件中，本次代码迁移不会自动创建：

1. **Actions**：确认允许本仓库 workflow 和使用的第三方 Actions。PR 验证使用只读权限；发布 job 才请求写权限。
2. **Pages**：Source 选择 GitHub Actions。检查 `github-pages` environment 的分支限制允许 main。`actions/configure-pages` 提供 base path，普通项目 Pages 对应 `/opencode-studio/`，自定义域名通常对应 `/`。
3. **GHCR**：首次构建后检查三个包的可见性与仓库 Actions 权限关联；公开部署需要公开包，否则拉取端必须认证。发布使用仓库的 `GITHUB_TOKEN`，无需把上游 PAT 复制过来。
4. **分支保护**：将 Build Validation 的 app/router 检查设为 required checks，并配置合并规则；具体检查名以首次 workflow 运行结果为准。

## Android：默认关闭，按需开启

桌面 Release 不依赖 Android 必须成功运行；默认跳过 Android job，发布说明不会宣称包含 APK。

需要 APK 时，先设置仓库 Secrets：

- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`
- `ANDROID_KEY_BASE64`：签名 keystore 的 Base64 内容

然后设置仓库变量 `ENABLE_ANDROID_RELEASE=true`。启用后 Android 构建失败会阻止 Release，避免发布缺失的产物。当前 Android/Tauri identifier 为 `com.opencode.studio`，不覆盖上游安装；新应用后续的覆盖升级仍需保持签名一致。

## 发布边界

更新检查与 Release 页面已经指向 `x893675/opencode-studio`，不是上游。没有 Release 时最新版本 API 可能返回 404；首次桌面发布后再验证更新提示。

当前仍是未配置开发者签名/公证的桌面构建，不应宣称 macOS 或 Windows 安装包已签名。macOS 隔离提示属于分发/签名问题；签名证书与 Apple 公证流程需单独配置。

GitHub Actions 的真正执行、Pages URL、GHCR 推送/拉取和平台安装包需在新仓库中验收；本地检查不能代替云端权限验证。
