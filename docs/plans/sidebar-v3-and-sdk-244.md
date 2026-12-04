# OpenCode 2.4.4 / SDK 升级 + 侧边栏 v3 重构方案

> 状态：方案（未实施）
> 目标版本：`@opencode/client@2.4.4`、OpenCode server `2.4.4`
> 关联：`docs/prototypes/sidebar-v3.html`（交互原型）、`docs/plans/sdk-2.4.4-adaptation.patch`（实测补丁）

---

## 0. 摘要

| 事项         | 结论                                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| 升级破坏面   | **很小**：`pnpm typecheck` 报 32 个错误，集中在 6 个文件，全部是字段重命名 + 字段删除，无接口签名变化                  |
| 升级工作量   | 约 **0.5~1 人天**（含验证）；实测补丁已跑通 typecheck / 全量单测 / build / lint                                        |
| 升级风险     | 低。新字段全部 `optional`，适配后对旧版 server 向后兼容                                                                |
| 侧栏重构依赖 | 需要升级后的 `project.list({ archived })`、`Project.time.archived`、`session.list({ archived })`；其余能力 2.0.21 已有 |
| 侧栏工作量   | P0 1~2 天 / P1 3~5 天 / P2 2~3 天                                                                                      |
| 顺序         | 先升级（独立 PR，功能不变），再改侧栏（按 P0→P2 拆 PR）                                                                |

---

# 第一部分：版本升级

## 1.1 现状与基线

| 项                 | 现在                                                                            | 目标             |
| ------------------ | ------------------------------------------------------------------------------- | ---------------- |
| `@opencode/client` | `2.0.21`（`package.json` 精确固定）                                             | `2.4.4`          |
| 本地 OpenCode 源码 | `2.4.4`（`/Users/zhuxiaowei/work/github/opencode`，HEAD `7e34fdc47c`）          | 同               |
| server（Docker）   | 默认装 **latest v2**（`docker/backend/Dockerfile` 的 `OPENCODE_VERSION=` 为空） | 固定 `2.4.4`     |
| server（桌面端）   | 用户本机 CLI，无内置                                                            | 文档标注最低版本 |

`AGENTS.md` 当前写着「`@opencode/client` 固定为 2.0.21，新版 SDK 的消息字段不兼容，升级需单独适配」。这句话在这次升级后需要改成 2.4.4 + `native` 字段约定。

### 升级方法（已实测）

```bash
git worktree add --detach /tmp/sdk244 HEAD
cd /tmp/sdk244 && pnpm install --frozen-lockfile
pnpm add @opencode/client@2.4.4        # 只改 package.json + pnpm-lock.yaml
pnpm run typecheck                     # 看破坏点
# 按 1.3 的映射改代码
pnpm run typecheck && pnpm run test:run && pnpm run build && pnpm exec eslint <改动文件>
```

> lockfile 会有约 2400 行增删（`pnpm add` 重解析），属正常；不要手工改 lock。

## 1.2 实测结果

| 检查                             | 结果                                                                                                                                                                                                                              |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run typecheck`（未改代码） | ❌ 32 errors / 6 files：`TS2339 x19`、`TS2353 x13`                                                                                                                                                                                |
| 错误分布                         | `store/messageStore.ts` 22、`store/messageStore.test.ts` 6、`preview/TimelinePreview.tsx` 1、`hooks/sessionStatsCompute.test.ts` 1、`features/message/parts/SystemPartViews.tsx` 1、`features/message/MessageRenderer.test.tsx` 1 |
| 按映射改完后 `typecheck`         | ✅ 通过                                                                                                                                                                                                                           |
| `pnpm run test:run`              | ✅ 192 files：186 passed / 6 skipped；1699 tests：1678 passed / 21 skipped                                                                                                                                                        |
| `pnpm run build`                 | ✅ 通过（无 `effect` 依赖缺失问题）                                                                                                                                                                                               |
| `eslint`（改动文件）             | ✅ 通过                                                                                                                                                                                                                           |

结论：**接口没有变化，只有消息/事件负载的字段改名与字段删除**。这是这次升级唯一需要适配的部分。

## 1.3 破坏性变更清单（逐项）

### A. `providerState` / `resultState` / `state` → `native`

同一个「服务商原始负载」在 2.4.4 统一收敛成一个字段名 `native`（类型 `SessionMessageNative`，与旧的 `SessionMessageProviderState` 同形：`{ [x: string]: JsonValue }`）。

| 位置                                       | 2.0.21                                    | 2.4.4                         |
| ------------------------------------------ | ----------------------------------------- | ----------------------------- |
| `SessionMessageAssistant`                  | `providerState?`                          | `native?`                     |
| `SessionMessageAssistantText`              | `state?`                                  | `native?`                     |
| `SessionMessageAssistantReasoning`         | `state?`                                  | `native?`                     |
| `SessionMessageAssistantTool`              | `providerState?` + `providerResultState?` | `native?`（**两个合成一个**） |
| 事件 `session.step.ended` / `step.failed`  | `providerState?`                          | `native?`                     |
| 事件 `session.reasoning.started` / `ended` | `state?`                                  | `native?`                     |
| 事件 `session.tool.called`                 | `state?`                                  | `native?`                     |
| 事件 `session.tool.success` / `failed`     | `resultState?`                            | `native?`                     |
| 事件 `session.compaction.ended`            | `providerState?`                          | `native?`                     |

> 语义注意：旧代码里「调用阶段」与「结果阶段」各存一份 provider 负载；2.4.4 只保留一份。投影时**后者覆盖前者**（`tool.native` 在 `called` 时写入，在 `success/failed` 时再覆盖），与旧行为中 `providerResultState` 优先的展示一致。

### B. 压缩消息删除两个字段

| 字段                                              | 影响                           | 处理                        |
| ------------------------------------------------- | ------------------------------ | --------------------------- |
| `recent`（`compaction.started` 与 `.ended` 都有） | 旧代码存进投影但**从未渲染**   | 直接删；类型与 fixture 同步 |
| `providerContext`（`compaction.ended`）           | 用来判定「服务商原生压缩」标签 | 改用 `native` 是否存在判定  |

```diff
- const providerContext = message.status === 'completed' ? message.providerContext : undefined
+ const providerContext = message.status === 'completed' ? message.native : undefined
  return providerContext ? t('system.providerCompaction') : t('system.contextCompacted')
```

> 兼容性：旧版 server 不会发 `native`，这段会退化成「上下文已压缩」，与升级前对旧 server 的表现一致，可接受。

### C. 纯新增字段（不需要改代码，按需取用）

| 类型                           | 新字段                                     | 后续可用处                                                         |
| ------------------------------ | ------------------------------------------ | ------------------------------------------------------------------ |
| `SessionInfo.time`             | `busy?`                                    | 忙碌态判定可少一处本地推断                                         |
| `SessionMessageAssistant.time` | `firstToken?`                              | 首 token 耗时展示（可选）                                          |
| `ProjectTime`                  | `archived?`                                | 判断项目是否被 sweep 归档                                          |
| `SessionListInput`             | `archived?`                                | 服务端过滤归档会话（当前靠本地过滤）                               |
| `ProjectListInput`             | `archived?`（`project.list` 首次有入参）   | 侧栏只要未归档项目                                                 |
| `SessionStructuredError`       | `retryAfterMs?`                            | 重试 UI 可显示倒计时                                               |
| `AgentInfo`                    | `instructions?`                            | 无                                                                 |
| `ServerInfo`                   | `hostname?`、`capabilities.persistentPty?` | 无                                                                 |
| `IntegrationMethod`            | 新增 `IntegrationExternalMethod`           | 集成设置页如按 kind 穷举需补一个分支（当前未穷举，typecheck 未报） |

### D. 行为层变化（类型检查发现不了，已人工核对）

| 变化                                                                | 影响                                     | 结论                                                                                                                                                                  |
| ------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.tool.success/failed` 的 `durable.version` 1→2              | 若有代码断言 version 会炸                | 本项目未断言，安全                                                                                                                                                    |
| 新增 `session.message.content.updated`                              | 新增事件                                 | 服务端 schema 注明 **replay-only**（只有回放旧版本事件时才出现）。当前 `src/api/events.ts` 的 switch 忽略未知事件；无需处理。若以后要支持旧会话回放中的内容替换，再补 |
| client 内部新增 `SharedEvents` 多路复用（一个连接广播给多个订阅者） | 断线时订阅者迭代器**正常结束**而不是抛错 | 现有循环把「迭代结束」当断开并 `scheduleReconnect`（`src/api/events.ts:679-690`），兼容                                                                               |
| `event.subscribe()` 新增按 `types` 过滤、`onActivity`               | 可选能力                                 | 未使用，不影响                                                                                                                                                        |
| peer deps 变为 `effect@4.1.0`、`solid-js>=1.9.0`                    | pnpm 未自动安装，构建通过                | 打 Docker/CI 时若开启 `strict-peer-deps` 需注意；当前 `pnpm install` 正常                                                                                             |

### E. 已确认**没有**变化的部分

`session.*`、`project.*`、`worktree.*`、`file.*`、`permission.*`、`pty.*`、`shell.*`、`vcs.*` 的方法名/入参/出参在本次升级中均未破坏（typecheck 覆盖全部调用点）。`@opencode/client/promise` 的导出面只增不减（新增 media 辅助函数）。

## 1.4 代码改动清单（按文件）

### 1. `package.json`

```diff
-    "@opencode/client": "2.0.21",
+    "@opencode/client": "2.4.4",
```

`pnpm-lock.yaml` 随之更新。

### 2. `src/store/messageStore.ts`（22 处）

```diff
-      existing.providerState = undefined
+      existing.native = undefined

-    message.providerState = data.providerState      // step.ended
+    message.native = data.native

-    message.providerState = data.providerState      // step.failed
+    message.native = data.native

-    const { sessionID, assistantMessageID, state: providerState } = data   // reasoning.started
+    const { sessionID, assistantMessageID, native: providerState } = data
-        state: providerState,
+        native: providerState,

-    const { sessionID, assistantMessageID, text, state: providerState } = data  // reasoning.ended
+    const { sessionID, assistantMessageID, text, native: providerState } = data
-      if (providerState !== undefined) reasoning.state = providerState
+      if (providerState !== undefined) reasoning.native = providerState

-    const { input: toolInput, executed, state: providerState } = input.data
+    const { input: toolInput, executed, native: providerState } = input.data
-          tool.providerState = providerState
+          tool.native = providerState

-    const { content, metadata, executed, resultState } = input.data
+    const { content, metadata, executed, native: resultState } = input.data
-          tool.providerResultState = resultState
+          tool.native = resultState

-    const { error, content, metadata, executed, resultState } = input.data
+    const { error, content, metadata, executed, native: resultState } = input.data
-          tool.providerResultState = resultState
+          tool.native = resultState

-    const { sessionID, inputID, reason, recent } = data
+    const { sessionID, inputID, reason } = data
-      recent: recent ?? '',

-    const { sessionID, reason, model, providerState, providerContext, text, recent, cost, tokens } = data
+    const { sessionID, reason, model, native, text, cost, tokens } = data
-        providerState,
-        providerContext,
+        native,
-        recent,
```

### 3. `src/features/message/parts/SystemPartViews.tsx`（1 处）

见 1.3.B。

### 4. `src/preview/TimelinePreview.tsx` + 5 个测试文件

删除 `recent: ''`、`recent: 'xxx'`，`providerContext: {...}` 换成 `native: {...}`。

> 完整补丁见 `docs/plans/sdk-2.4.4-adaptation.patch`（不含 lockfile）。

### 5. `AGENTS.md`

- 「`@opencode/client` 固定为 2.0.21，新版 SDK 的消息字段不兼容」→ 改成 2.4.4，并写明：
  - 「服务商原始负载统一叫 `native`（assistant/text/reasoning/tool 与对应事件），不要再写 `providerState`/`resultState`」；
  - 「升级前先跑 `pnpm add @opencode/client@<v>` 后 `pnpm run typecheck`，本项目对 SDK 的耦合主要在 `messageStore`」。

## 1.5 部署侧同步（容易漏）

1. **Docker backend**：`OPENCODE_VERSION` 默认空 = 装 latest，client 与 server 会漂移。建议在 `.env`/compose 固定 `OPENCODE_VERSION=2.4.4`，CI 发布镜像时也带上，保证 typecheck 的基线与运行时一致。
2. **桌面端**：不内置 CLI，用户自装。在 README / 设置页「连接状态」里加最低 server 版本提示（缺失 `native` 不影响功能，只是服务商压缩标签退化）。
3. **兼容矩阵**（写进文档即可）：

| client         | server 2.0.x                  | server 2.4.x                |
| -------------- | ----------------------------- | --------------------------- |
| 2.0.21（现在） | ✅                            | ⚠️ 新字段读不到（当前状态） |
| 2.4.4（目标）  | ✅ 新字段为 undefined，已容错 | ✅                          |

## 1.6 验证与回滚

```bash
pnpm run typecheck
pnpm run lint
pnpm run test:run
pnpm run build
# 手工：连一个 2.4.4 server，验证流式（text/reasoning/tool）、压缩、重连
```

手工回归重点（单测覆盖不到真实 SSE）：

1. 流式文本 / 思考 / 工具调用状态迁移（streaming→running→completed/error）；
2. 压缩：`native` 存在时显示「服务商压缩」，否则「上下文已压缩」；
3. 断线重连：拔网/停 server，恢复后列表与消息补偿拉取正常；
4. 多服务器：两个 server 同时订阅，互不串台。

回滚：`git revert` 升级 commit（含 lockfile）即可；无数据迁移、无持久化格式变化。

---

# 第二部分：侧边栏 v3 重构（升级后实施）

## 2.1 要解决的问题（已核实）

| #   | 问题                                  | 根因                                                                                                                                                                      |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 顶部「新对话」不说明会话建在哪个项目  | 新建只在发首条消息时发生，目标目录取自 `currentDirectory`；为 undefined 时不传 `location`，server 用 `process.cwd()`（`packages/server/src/handlers/session.ts:105-112`） |
| 2   | 「全局」语义混乱、项目要手动添加      | 同一个值被当成「未选择项目」和「全部会话列表」；同时 v2 里真的存在 `id="global"` 的遗留项目行（v1 迁移桶），被 UI 当成了产品概念                                          |
| 3   | 跨项目列表无项目标识                  | 「全局」文件夹用空目录请求，拿到全服务器会话；会话行 `showDirectory={false}`                                                                                              |
| 4   | 多服务器同样问题 + 服务器节点一键三义 | `MultiServerFolderList` 的服务器行同时做切焦点/展开/进新建页                                                                                                              |

## 2.2 信息架构

```
[服务器]（仅多服务器模式）
  └─ 项目（Project，v2 实体，canonical + name/icon/vcs）
       └─ 工作区（worktree，可选二级，P2）
            └─ 会话
```

Tab：**项目 / 全部会话 / 活跃**。删除「全局」这个词。

交互规则：

| 动作                   | 行为                                                      |
| ---------------------- | --------------------------------------------------------- |
| 点项目行               | 设为当前项目 + 展开（折叠只走左侧箭头）                   |
| hover 项目行 `＋`      | 在该项目 `canonical` 目录新建会话（显式传 `location`）    |
| 顶部主按钮             | 「在 _&lt;项目名&gt;_ 新建 ⌘N」；无项目上下文时禁用并提示 |
| 点会话                 | 打开到焦点 pane，项目焦点跟随                             |
| 「全部会话」           | 时间倒序 + `项目 · 分支` 徽标 + 项目筛选 chip             |
| 服务器节点（多服务器） | **只折叠/展开**；「设为当前服务器」放 `⋯` 菜单            |
| 项目 `⋯`               | 置顶 / 重命名（`project.update`）/ 从侧栏隐藏（本地）     |

## 2.3 数据层设计

新增 `src/store/projectsStore.ts`（每服务器一份）：

```ts
// 1) 拉项目
const list = await sdk.project.list({ archived: false })   // 2.4.4 新增入参

// 2) 与「有会话」求交（关键：project.list 会包含仅浏览过的目录）
const withSessions = new Set(sessionIndexStore.getSnapshot(serverId).sessions.map(s => s.projectID))

// 3) 按 canonical 路径去重（同一目录可能有多个 project id：先非 git、后识别为 git）
//    保留 time.active 更大的一条
const byPath = new Map<string, Project>()
for (const p of list) { ... }

// 4) 过滤遗留桶
if (p.id === 'global') continue

// 5) 排序：会话派生的最近活跃 > project.time.active
lastActive = max(session.time.updated) ?? project.time.active
```

要点与依据：

| 决策                                        | 理由                                                                                                                                                                                               |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 必须与「有会话」求交                        | `Project.resolve` 在**任何**带 `location[directory]` 的请求上建行（打开文件树、浏览添加项目对话框都会），且只有磁盘目录消失 + 闲置 1h 才归档（`project.ts:484`）。不交集就会列出「只是看过」的目录 |
| 按 `canonical` 去重                         | 同一目录可能先后对应两个 project id；官方 app 也是按 path 去重保留最新                                                                                                                             |
| 排序优先用会话时间                          | `time.active` 会被「浏览目录」刷新，且 60s 节流（`ACTIVATE_INTERVAL`），不能精确代表会话活跃                                                                                                       |
| 不用 `time.active` 判断「有无会话」         | 同上                                                                                                                                                                                               |
| 会话归属用 `projectID`，不是目录            | `session.list` 的 `directory` 是字符串精确匹配；worktree/子目录会漏。`projectID` 才是身份                                                                                                          |
| 多服务器 key 用 `${serverId}::${projectID}` | project id 只在单台 server 内唯一                                                                                                                                                                  |
| 工作区走 `worktree.list({ projectID })`     | 2.4.4 的 upsert 把 `Project.sandboxes` 写成 `[]`（仅 v1 迁移来的旧行可能残留值），worktree 已迁到独立表；不要依赖 `sandboxes`                                                                      |
| 隐藏/置顶存本地                             | 服务端没有归档项目 API，只有磁盘消失才归档；官方 app 的 `projects.used/hide` 也是本地                                                                                                              |

### 会话计数（没有计数接口）

- 默认视图：用 `sessionIndexStore` 首页（建议从 200 提到 500，对齐官方 `HOME_SESSION_PAGE_LIMIT = 500`）算近似计数与「最近 N 条」；
- 展开某项目时：`session.list({ project, parentID: null, limit: 20, archived: false })` 精确拉取 + cursor 续页；
- 不用「每个项目打一次 limit=1」——N 个项目 N 次请求，浏览过的项目多时很贵。

### 新建会话

```ts
// 永远显式传 location，绝不依赖 server cwd
await session.create({ location: { directory: project.canonical } })
// worktree：directory 换成所选 worktree
```

## 2.4 组件改造清单

| 文件                                                  | 改动                                                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/store/projectsStore.ts`                          | **新增**：project.list + 交集 + 去重 + 排序 + TTL(60s) + `project.updated` 增量                                  |
| `src/hooks/useProjects.ts`                            | **新增**：`useProjects(serverId)`，返回分组后的项目树                                                            |
| `src/utils/projectIdentity.ts`                        | **新增**：`pathKey`、显示名（`name` → basename）、`serverProjectKey`                                             |
| `src/features/chat/sidebar/SidePanel.tsx`             | Tab 改为 项目/全部会话/活跃；顶部按钮带项目名；下拉只保留「打开其他项目」；删除 global 分支                      |
| `src/features/chat/sidebar/FolderRecentList.tsx`      | 拆成「项目会话列表」：入参从 `projects[]` 改为 `projectID`，去掉 global 项目与拖拽排序（排序交给 projectsStore） |
| `src/features/chat/sidebar/MultiServerFolderList.tsx` | 服务器行只折叠；项目列表来自 `useProjects(serverId)`                                                             |
| `src/features/chat/sidebar/SearchResults.tsx`         | 结果带项目/分支徽标；点结果同时设项目上下文                                                                      |
| `src/contexts/DirectoryContext.tsx`                   | `currentDirectory` 由「选中的项目 + 工作区」派生，不再作为项目身份                                               |
| `src/App.tsx`                                         | `handleNewSession` 带 `projectID/directory`；`navigatePaneHome` 不再允许「无项目」新建                           |
| `src/store/sessionIndexStore.ts`                      | 首页 limit 200→500；透传 `archived: false`                                                                       |
| `src/locales/{zh-CN,en}/chat.json`                    | 删 `sidebar.global` / `globalProjectHint`；新增「全部会话」「还没有会话」「在 X 新建」等                         |

### 数据迁移

- `saved-directories`（`opencode-saved-directories`）→ 只用于「置顶 / 别名 / 自定义顺序」，不再决定列表内容；
- `opencode-sidebar-global-folder-index`：废弃；
- `opencode-recent-projects`：可保留给「打开其他项目」排序。

## 2.5 分阶段与验收

### P0（1~2 天，纯 UI/文案，可先合）

- [ ] 删除「全局」入口与提示文案；Tab 变 项目/全部会话/活跃
- [ ] 会话行在跨项目视图显示 `项目 · 分支`
- [ ] 顶部按钮显示目标项目名；无项目时禁用
- [ ] 项目行 hover `＋`，点击在该项目新建（显式 location）

验收：新建会话后，会话行出现在对应项目下；「全部会话」任意一行都能看出项目。

### P1（3~5 天，数据层）

- [ ] `projectsStore` + `useProjects`，项目自动发现（交互过滤 + pathKey 去重）
- [ ] 项目展开时按 `project` 拉会话（cursor 分页）
- [ ] 置顶/重命名/隐藏落本地 + `project.update`
- [ ] `saved-directories` 迁移为 pinned/alias

验收：新机器/新 server 首次打开，侧栏直接列出所有「有会话」的项目，无需手动添加；浏览过的空目录不出现。

### P2（2~3 天）

- [ ] 多服务器：服务器节点只折叠，`⋯` 里切当前服务器
- [ ] 工作区（worktree）二级 + `worktree.list`
- [ ] 「全部会话」跨服务器筛选 chip
- [ ] 收起态的 49px 图标轨（项目首字母 + 运行角标）

验收：两台 server 同时列项目互不串台；worktree 会话归到所属项目而不是独立项目。

## 2.6 风险登记

| 风险                                        | 影响             | 缓解                                                                                               |
| ------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| `project.list()` 含大量「浏览过」的目录     | 项目列表脏       | 与 `sessionIndexStore` 求交；「打开项目」才落 pinned                                               |
| 同一目录多个 project id                     | 重复行           | `pathKey(canonical)` 去重，保留 `time.active` 最新                                                 |
| 会话 projectID 会被改写（目录后识别为 git） | 缓存错位         | 不长期缓存 session→project；每轮从 store 重算                                                      |
| 首页索引只有 200/500 条                     | 老项目会话数偏小 | 计数标注为近似；展开时精确拉取；后台按 cursor 继续补                                               |
| `time.active` 被浏览行为刷新                | 排序抖动         | 排序以会话时间为准，`time.active` 仅兜底                                                           |
| 多服务器 project id 冲突                    | 串台             | 统一 `${serverId}::${projectID}`                                                                   |
| 旧版 server 没有 `project.list({archived})` | 调用报 400       | 升级后 client 2.4.4 对 2.0.x server 需要降级调用：先带参，失败再不带参（或按 server version 判断） |

最后一条是唯一需要「按 server 版本分支」的地方，建议实现成：

```ts
const projects = await sdk.project.list({ archived: false }).catch(() => sdk.project.list()) // 旧 server 不认 archived 参数
```

## 2.7 采用的新 API 一览

| 用途            | 调用                                                                        | 版本要求                  |
| --------------- | --------------------------------------------------------------------------- | ------------------------- |
| 项目列表        | `project.list({ archived: false })`                                         | 2.4.x（2.0.x 用无参兜底） |
| 项目元信息      | `Project.{name, icon, vcs, time.active, time.archived, canonical}`          | 2.4.x（`archived` 新增）  |
| 项目重命名/图标 | `project.update({ projectID, name, icon, canonical })`                      | 2.0.x 起                  |
| 项目内会话      | `session.list({ project, parentID: null, limit, cursor, archived: false })` | `archived` 2.4.x          |
| 工作区          | `worktree.list({ projectID })`                                              | 2.0.21 起                 |
| 新建会话        | `session.create({ location: { directory } })`                               | 2.0.x 起                  |
| 全局最近会话    | `session.list({ parentID: null, limit: 500, order: 'desc' })`               | 2.0.x 起                  |

---

# 附录 A：调研证据（opencode 2.4.4 源码）

| 结论                                                                       | 位置                                                                                     |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 项目列表排除归档、按 `time.active` 倒序                                    | `packages/core/src/project.ts:263`                                                       |
| 任何 location 请求都会 persist 项目行                                      | `packages/core/src/location.ts:31`                                                       |
| 仅「磁盘目录消失 + 闲置 1h」才归档                                         | `packages/core/src/project.ts:484`                                                       |
| `time.active` 60s 节流；Location 建立与 durable 会话事件都会刷新           | `packages/core/src/project.ts:68,316`；`packages/core/src/location-lifecycle.ts:46,52`   |
| git 项目 id 由 remote / 根 commit / 目录 hash 推导，clone 与 worktree 共用 | `packages/core/src/project.ts:330-470`                                                   |
| 会话 projectID 会随目录识别被改写                                          | `packages/core/src/session/projector.ts:880-915`                                         |
| `session.list` 的 `directory` 是精确匹配，`project` 才是身份               | `packages/core/src/session/store.ts:161-207`                                             |
| `session.create` 缺省 `process.cwd()`                                      | `packages/server/src/handlers/session.ts:105-112`                                        |
| `global` 是 v1 迁移遗留桶，且不被 sweep 归档                               | `packages/core/src/project.ts:497`；`packages/core/src/database/v1-migration.bun.ts:554` |
| 官方 app 只列「用过的项目」并按路径去重                                    | `packages/app/src/runtime/server/runtime.tsx:290-340`                                    |
| 官方新建会话 = draft + 显式 directory                                      | `packages/app/src/shell/tabs/project-sessions.ts:29-35`                                  |
| `content.updated` 为 replay-only                                           | `packages/schema/src/session-event.ts:148`                                               |

# 附录 B：本仓库实测记录

- 临时 worktree：`/private/var/folders/.../T/opencode/sdk244`
- 升级命令：`pnpm add @opencode/client@2.4.4`
- typecheck 原始输出：32 errors / 6 files（详见第一部分 1.2）
- 适配补丁：`docs/plans/sdk-2.4.4-adaptation.patch`
- 适配后：`typecheck` ✅、`test:run` 1678 passed ✅、`build` ✅、`eslint` ✅

# 附录 C：原型

- 文件：`docs/prototypes/sidebar-v3.html`（单文件、mock 数据、可直接浏览器打开）
- 覆盖：项目/全部会话/活跃三视图、项目行 `＋`、项目徽标、多服务器分组、49px 图标轨、四个问题的标记（①新建归属 ②删全局 ③项目身份 ④服务器降级）

---

# 附录 D：实施记录（已落地）

## D.1 与方案的差异

| 方案                             | 实际实现                                                                                       | 原因                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `FolderRecentList` 改造          | 新写 `ProjectsPane.tsx`，删除 `FolderRecentList` / `MultiServerFolderList` / `projectGrouping` | 三者数据模型都基于「目录字符串」，与 project 身份冲突，改造量大于重写                 |
| 会话计数从 200 提到 500          | 索引首页保持 200，展开项目时用 `session.list({ project })` 精确拉                              | 首屏速度优先；计数本来就标注为近似，展开即精确                                        |
| worktree 二级                    | 未做                                                                                           | 会话不按 worktree 分开也能正确归属项目；二级会显著增加展开/折叠与移动端复杂度         |
| 收起态 49px 图标轨（项目首字母） | 未做                                                                                           | 收起态既有交互（点项目/搜索自动展开）已覆盖入口；图标轨需要额外的一列渲染与角标数据源 |
| `DirectoryContext` 改为派生      | 未改                                                                                           | `currentDirectory` 本来就由 URL 派生；项目归属改由 `useProjects` 计算，无需动 context |
| `ProjectSelector` 复用           | 删除 `ProjectSelector.tsx`（及其测试与 barrel 导出）                                           | 它把 `global` 当产品概念，侧栏已改用 `ProjectsPane` + 顶部下拉                        |

## D.2 数据层最终形态

- `src/store/projectsStore.ts`：`project.list({ archived: false })`（旧 server 回退无参）、60s TTL、失败退避、`project.updated` 增量；置顶/隐藏/别名走 per-server storage。
- `src/hooks/useProjects.ts`：`project.list` ∩ （索引里有会话 ∪ 置顶 ∪ 旧 saved-directories），排除 `global`，按 canonical 去重（保留最近活跃的那条 identity），置顶按操作顺序、其余按会话时间倒序。
- `src/hooks/useProjectSessions.ts`：展开项目时按 project id 拉第一页，每个 id 各自 cursor 续页并合并去重，同时把索引里的新会话并进来。
- `src/utils/projectIdentity.ts`：`serverProjectKey` / `projectDisplayName` / `pathKey` / `dedupeProjectsByPath` / `projectContainsDirectory`。

## D.3 交互最终形态

| 位置                   | 行为                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| Tab                    | 项目 / 全部会话 / 活跃（「全局」已删）                                                        |
| 顶部主按钮             | 「在 _&lt;项目名&gt;_ 新建 ⌘N」；无项目上下文时禁用，点击展开项目下拉                         |
| 项目行                 | 点行=切项目，左侧箭头折叠；hover 出现 `＋`（新建）与 `⋯`（置顶 / 重命名 / 隐藏）              |
| 项目下会话             | 默认 6 条，超出显示「展开更多会话」，到底再点「加载更多会话」                                 |
| 全部会话               | 时间分组（今天/昨天/本周/更早）+ 项目徽标（多服务器再加服务器徽标）+ 项目筛选 chip + 索引续页 |
| 服务器节点（多服务器） | 只折叠/展开，不再兼任切焦点与新建                                                             |
| 搜索                   | 项目（名称/路径，本地）+ 会话（服务端 title 搜索），会话行带项目名                            |
| 添加项目               | `location.get` 注册项目行 → 刷新 `projectsStore` → 自动置顶（否则会被「有无会话」过滤掉）     |

## D.4 验证

```
pnpm run typecheck   ✅
pnpm run lint        ✅ 0 error（69 pre-existing warnings）
pnpm run test:run    ✅ 189 files / 1694 passed, 21 skipped
pnpm run build       ✅
node scripts/i18n-key-audit.mjs  ✅ 仅剩 2 条既有缺失（chat:inputArea.*）
```

新增测试：

- `src/utils/projectIdentity.test.ts`（5）
- `src/hooks/useProjects.test.tsx`（6）
- `src/hooks/useProjectSessions.test.tsx`（4）
- `src/features/chat/sidebar/ProjectsPane.test.tsx`（3）
- `src/features/chat/sidebar/SidePanel.test.tsx`（3）

## D.5 已知遗留

- `project.list()` 里「只是浏览过」的行仍在服务端累积（没有归档 API），只在客户端过滤。
- 索引首页 200 条：极端多的服务器下「全部会话」首屏只覆盖最近 200 条，可点「加载更多会话」续页。
- 多服务器模式的置顶会话区沿用旧行为（单服务器才展示）：`pinnedSessionsStore` 的 key 只有 sessionId，跨服务器会串。

## D.6 默认只展示最近 7 天（2026-12-04 追加）

上线后的问题：项目和会话一次全铺开，真正在动的几个被埋掉。改为默认只看窗口内的条目。

| 位置         | 默认                                                                        | 展开方式                                                                 |
| ------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 项目         | 最近 7 天有活动的项目；**置顶项目**与**当前项目**（目录匹配）例外，始终显示 | 列表底部「加载更早的项目（N）」                                          |
| 项目下的会话 | 最近 7 天内更新的会话；**正在看的会话**例外，避免点进去那一行消失         | 「加载更早的会话（N）」→ 已拉取的展开完再「加载更多会话」走服务端 cursor |
| 全部会话     | 同上                                                                        | 「加载更早的会话（N）」→ 之后再「加载更多会话」翻索引下一页              |

- 窗口常量在 `src/utils/recentWindow.ts`（`RECENT_WINDOW_MS` / `isWithinRecentWindow`）。
- 取「最近 7 天」而不是自然周：周一会把列表塌成当天一条；滚动窗口也让「本周」分组边界和折叠边界用同一个常量（`allSessionBucket` 复用 `recentCutoff`），被折叠的行一定落在「更早」。
- 原来的「项目下默认 6 条」被时间窗口取代（`COLLAPSED_SESSION_COUNT` 与 `sidebar.showMoreChats` 一起删除）：两个嵌套的折叠门只会让人多点两次。
- 置顶项目不参与窗口：置顶是显式意图，被时间挡住等于置顶失效。

## D.7 上下文占用从侧栏移到会话页（2026-12-04 追加）

侧栏底部原本是一个按钮里塞了两件事：**会话级**的上下文环形进度（`75.7k / 1.0M · 8%`）和**全局**的「外观 / 宽屏 / 分享 / 设置 / 连接状态」菜单。在全局导航区的底端放会话指标既突兀，又让「点开其实是系统设置」成为预期外的结果；没有会话时还要显示一个 `0%` 的空环。

| 位置           | 改前                                                  | 改后                                                                     |
| -------------- | ----------------------------------------------------- | ------------------------------------------------------------------------ |
| 侧栏底部       | 环形进度 + `75.7k / 1.0M` + `8%`，点击开设置菜单      | 只有 `⚙ 设置`（右下角小点是连接状态），菜单里去掉了「上下文用量」块     |
| 会话页输入框   | —                                                     | 工具栏右侧、附件按钮左侧一个小环 + 百分比，点击开上下文详情              |
| 阈值           | 70% 黄 / 90% 红（侧栏环）                             | 同上，平时低对比度灰字，接近上限才自我强调                               |

- 位置选在输入框工具栏右侧、**附件按钮左侧**：紧贴输入动作，但不和发送按钮同组（避免误认成发送态）。
- 无消息时 `ContextMeter` 返回 null，连按钮一起不渲染，工具栏不会留空位。
- `ContextMeter`（`src/features/chat/input/ContextMeter.tsx`）没有消息时整块不渲染，不再出现 `0%`；窄屏只留环。
- `useSessionStats(contextLimit, sessionId?)` 支持按会话取值：**分屏下每个 pane 必须显示自己的用量**，不能统一跟 focused pane 走。`undefined` = 跟随 focused（保留旧调用语义），`null` = 明确「新会话，没有会话」，不回退到 focused。
- `contextLimit` 改为从 `ChatPane`（`currentModel?.limit?.context`）直接传给 `InputBox`，原先 `App → Sidebar → SidePanel → SidebarFooter` 那条透传链整条删除。
- `ContextDetailsDialog` 增加可选 `sessionId`，从输入框打开时看的是当前 pane 的会话。

测试：`ContextMeter.test.tsx`（7）、`InputFooter.test.tsx`（3）、`SidebarFooter.test.tsx`（3）、`useSessionStats.test.tsx` 新增 3 条（其中「指定 sessionId」「显式 null 不回退」在旧实现上会失败）。

## D.8 祖先目录项目抢「当前项目」（2026-12-04 追加）

home 目录被当成项目后（`/Users/zhuxiaowei`），它与真正在用的项目 `/Users/zhuxiaowei/work/github/opencode-studio` 都满足 `projectContainsDirectory`，于是**两行同时高亮、同时自动展开**，而且 home 还永远跳过 7 天窗口常驻列表顶部。

修法：多个项目根都包含 `currentDirectory` 时，**只认路径最深（最长）的那个**。`ServerProjects` 里算出唯一的 `currentProjectKey`，`ProjectGroup` 的高亮与自动展开、`visibleProjects` 的窗口豁免都用它。

- 子目录场景不受影响：在 `/w/proj/src/features` 开会话，`/w/proj` 仍是唯一的当前项目。
- 测试：`ProjectsPane.test.tsx` 新增 3 条（祖先不抢高亮、子目录仍归父项目、窗口豁免只给最深命中），前两条在旧实现上失败。
