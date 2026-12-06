# 快捷键

> 本文描述**改造后的目标键位**。改造前的键位、以及改造中要修的 bug，见 §5；新旧对照见 §6。
> 桌面端 = Tauri 壳（macOS / Windows / Linux），Web 端 = 浏览器部署。

## 1 基本规则

| 规则               | 说明                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Leader（主修饰键） | macOS = `⌘`；Windows / Linux = `Ctrl`。注册表里写作 `Leader+X`，运行时展开                                                             |
| 匹配依据           | 字母、数字、符号按**物理键位**匹配（`KeyboardEvent.code`），所以 `⌘⇧[`、`⌥` 组合、非 US 布局都能命中；`Esc` / `↵` / 方向键等仍按 `key` |
| 作用域             | `global` 全局生效；`terminal` 只在终端聚焦时生效（终端复制/粘贴走这一层）                                                              |
| 可改绑             | 设置 → 键盘快捷键。每项可按平台改绑、可清空为「未设置」、可单独重置                                                                    |
| 存储               | `opencode-keybindings:v2`，按平台分桶，改 macOS 的绑定不会影响 Windows 默认                                                            |
| 书写 vs 显示       | 本文用 `⌘⇧P` 这种习惯写法；界面上 macOS 按 Apple 顺序显示为 `⇧ ⌘ P`，Windows / Linux 显示为 `Ctrl + Shift + P`                         |

## 2 桌面端默认快捷键

### 2.1 通用

| 操作           | 动作 ID                 | macOS  | Windows        | Linux          |
| -------------- | ----------------------- | ------ | -------------- | -------------- |
| 命令面板       | `commandPalette`        | `⌘⇧P`  | `Ctrl+Shift+P` | `Ctrl+Shift+P` |
| 打开设置       | `openSettings`          | `⌘,`   | `Ctrl+,`       | `Ctrl+,`       |
| 打开快捷键设置 | `openSettingsShortcuts` | 未设置 | 未设置         | 未设置         |
| 打开项目       | `openProject`           | `⌘O`   | `Ctrl+O`       | `Ctrl+O`       |
| 切换侧边栏     | `toggleSidebar`         | `⌘B`   | `Ctrl+B`       | `Ctrl+B`       |
| 切换右侧面板   | `toggleRightPanel`      | `⌘⇧B`  | `Ctrl+Shift+B` | `Ctrl+Shift+B` |
| 聚焦输入框     | `focusInput`            | `⌘L`   | `Ctrl+L`       | `Ctrl+L`       |
| 保存当前文件   | `saveFile`              | `⌘S`   | `Ctrl+S`       | `Ctrl+S`       |
| 切换主题       | `toggleTheme`           | 未设置 | 未设置         | 未设置         |

### 2.2 会话

| 操作         | 动作 ID              | macOS  | Windows         | Linux           |
| ------------ | -------------------- | ------ | --------------- | --------------- |
| 新建会话     | `newSession`         | `⌘N`   | `Ctrl+N`        | `Ctrl+N`        |
| 上一个会话   | `previousSession`    | `⌘⌥↑`  | `Ctrl+Alt+Up`   | `Ctrl+Alt+Up`   |
| 下一个会话   | `nextSession`        | `⌘⌥↓`  | `Ctrl+Alt+Down` | `Ctrl+Alt+Down` |
| 上一个标签   | `previousTab`        | `⌘⇧[`  | `Ctrl+Shift+[`  | `Ctrl+Shift+[`  |
| 下一个标签   | `nextTab`            | `⌘⇧]`  | `Ctrl+Shift+]`  | `Ctrl+Shift+]`  |
| 关闭当前标签 | `closeTab`           | 未设置 | 未设置          | 未设置          |
| 归档会话     | `archiveSession`     | 未设置 | 未设置          | 未设置          |
| 聚焦会话搜索 | `focusSessionSearch` | 未设置 | 未设置          | 未设置          |

Linux 备注：`Ctrl+Alt+Up/Down` 在部分 GNOME / KDE 配置下与工作区切换重叠，冲突检测会提示，可按需改绑。

### 2.3 终端

| 操作         | 动作 ID                  | macOS | Windows        | Linux          |
| ------------ | ------------------------ | ----- | -------------- | -------------- |
| 切换终端     | `toggleTerminal`         | `⌘J`  | `Ctrl+J`       | `Ctrl+J`       |
| 新建终端     | `newTerminal`            | `⌘⇧J` | `Ctrl+Shift+J` | `Ctrl+Shift+J` |
| 复制终端选区 | `terminal.copySelection` | `⌘C`  | `Ctrl+Shift+C` | `Ctrl+Shift+C` |
| 粘贴到终端   | `terminal.paste`         | `⌘V`  | `Ctrl+Shift+V` | `Ctrl+Shift+V` |

- macOS 与 Terminal.app / iTerm2 一致：`⌘C` 复制、`⌘V` 粘贴；`⌃C` 始终是 SIGINT。
- Windows / Linux 与 Windows Terminal 一致：`Ctrl+Shift+C/V`；`Ctrl+C` 始终是 SIGINT。
- 无选区时复制键不拦截，直接透传给 pty。

### 2.4 模型 / 消息 / 权限

| 操作         | 动作 ID            | macOS | Windows        | Linux          |
| ------------ | ------------------ | ----- | -------------- | -------------- |
| 选择模型     | `selectModel`      | `⌘⇧M` | `Ctrl+Shift+M` | `Ctrl+Shift+M` |
| 切换 Agent   | `toggleAgent`      | `⌘⇧A` | `Ctrl+Shift+A` | `Ctrl+Shift+A` |
| 发送消息     | `sendMessage`      | `⌘↵`  | `Ctrl+Enter`   | `Ctrl+Enter`   |
| 取消消息     | `cancelMessage`    | `Esc` | `Esc`          | `Esc`          |
| 复制最后回复 | `copyLastResponse` | `⌘⇧K` | `Ctrl+Shift+K` | `Ctrl+Shift+K` |
| 免确认执行   | `toggleFullAuto`   | `⌘⇧Y` | `Ctrl+Shift+Y` | `Ctrl+Shift+Y` |

### 2.5 窗格

| 操作           | 动作 ID                | macOS  | Windows                | Linux  |
| -------------- | ---------------------- | ------ | ---------------------- | ------ |
| 聚焦下一个窗格 | `focusNextPane`        | `⌘⌥→`  | `Ctrl+Alt+Right`       | 未设置 |
| 聚焦上一个窗格 | `focusPrevPane`        | `⌘⌥←`  | `Ctrl+Alt+Left`        | 未设置 |
| 向右分屏       | `splitRight`           | `⌘⌥⇧→` | `Ctrl+Alt+Shift+Right` | 未设置 |
| 向下分屏       | `splitDown`            | `⌘⌥⇧↓` | `Ctrl+Alt+Shift+Down`  | 未设置 |
| 关闭窗格       | `closePane`            | `⌘⌥W`  | `Ctrl+Shift+W`         | 未设置 |
| 窗格全屏切换   | `togglePaneFullscreen` | `⌘⌥F`  | `Ctrl+Shift+F`         | 未设置 |

Linux 的窗格类默认留空：GNOME / KDE 占用 `Ctrl+Alt+方向键`（工作区切换）与 `Ctrl+Alt+F1..F12`（VT 切换，不可拦截）。首次使用窗格操作时设置页给出建议（`Alt+Shift+方向键`），由用户确认绑定。

### 2.6 为什么 Windows / Linux 不用 `Ctrl+Alt+字母`

`Ctrl+Alt+字母` 在德语、波兰语等布局下是 AltGr，会产出 `{` `[` `ć` 等字符。默认值里只有方向键用 `Ctrl+Alt`，字母类一律 `Ctrl+Shift`；派发层还会在 `getModifierState('AltGraph')` 为真时整体跳过。

## 3 Web 端

**Web 端不注册应用级快捷键。** 浏览器层的组合键（`Ctrl+N/T/W/O/S/P/J/L`、`Ctrl+Tab`、`Ctrl+PageUp/Down`、`⌘⇧[`、DevTools 的 `Ctrl+Shift+C/I/J` 等）无法被页面拦截，与其给出「按了没反应」的键位，不如换成命令面板。

### 3.1 Web 端唯一键盘入口：命令面板

| 入口     | macOS                                     | Windows / Linux |
| -------- | ----------------------------------------- | --------------- |
| 命令面板 | `⌘⇧P`                                     | `Ctrl+Shift+P`  |
| 界面按钮 | 标题栏 / 侧栏的命令面板按钮（不需要键盘） | 同左            |

`⌘⇧P` / `Ctrl+Shift+P` 是浏览器未占用的组合（只在 DevTools 打开时被 DevTools 的命令菜单用掉），所以 Web 端只保留这一个键；其余动作全部通过面板输入执行。若后续决定 Web 端连这个键也不要，删掉一个绑定即可，按钮入口不受影响。

### 3.2 命令面板必须覆盖的动作

Web 端等于「命令面板即快捷键」，所以下面每个动作都要有对应的面板命令；桌面端同一份命令也会出现（右侧显示快捷键提示）。

| 分类 | 面板命令                                  | 对应桌面快捷键（macOS）         |
| ---- | ----------------------------------------- | ------------------------------- |
| 通用 | 打开设置 / 打开快捷键设置 / 打开项目      | `⌘,` / — / `⌘O`                 |
| 通用 | 切换侧边栏 / 切换右侧面板 / 聚焦输入框    | `⌘B` / `⌘⇧B` / `⌘L`             |
| 通用 | 保存当前文件 / 切换主题                   | `⌘S` / —                        |
| 会话 | 新建会话 / 上一个会话 / 下一个会话        | `⌘N` / `⌘⌥↑` / `⌘⌥↓`            |
| 会话 | 上一个标签 / 下一个标签 / 关闭当前标签    | `⌘⇧[` / `⌘⇧]` / —               |
| 会话 | 归档会话 / 聚焦会话搜索                   | — / —                           |
| 终端 | 切换终端 / 新建终端                       | `⌘J` / `⌘⇧J`                    |
| 模型 | 选择模型 / 切换 Agent                     | `⌘⇧M` / `⌘⇧A`                   |
| 消息 | 发送消息 / 取消消息 / 复制最后回复        | `⌘↵` / `Esc` / `⌘⇧K`            |
| 权限 | 免确认执行                                | `⌘⇧Y`                           |
| 窗格 | 聚焦下一个 / 上一个窗格                   | `⌘⌥→` / `⌘⌥←`                   |
| 窗格 | 向右分屏 / 向下分屏 / 关闭窗格 / 窗格全屏 | `⌘⌥⇧→` / `⌘⌥⇧↓` / `⌘⌥W` / `⌘⌥F` |
| 工具 | 密码与密钥 / 格式工具 / 时间戳转换        | 无快捷键（面板直达）            |

上述命令已全部接入命令面板。`归档会话` 的功能尚未实现，只在注册表里占位，不提供面板命令。

Web 端设置页的「键盘快捷键」不再渲染可编辑列表，改为一行说明（Web 不注册快捷键）。

### 3.3 Web 端保留的键盘行为

这些不是应用级快捷键，是组件/终端/浏览器的本地行为，Web 端照常可用：

| 场景                | 行为                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 输入框              | `Ctrl/Cmd+Enter` 发送（macOS 上 `⌘↵` 是默认键，`Ctrl+↵` 作为兼容别名同样可用）（面板的 `sendMessage` 同一入口）；`Enter` 换行；`↑`/`↓` 召回历史 |
| 弹窗 / 下拉         | `Esc` 关闭；`Enter` 确认（由各组件自己处理）                                                                                                    |
| 命令面板            | `↑`/`↓` 选择、`Enter` 执行、`Esc` 关闭                                                                                                          |
| 斜杠命令 / `@` 提及 | `↑`/`↓`/`←`/`→`/`Enter`/`Tab`/`Esc`                                                                                                             |
| 终端                | `Ctrl+C` = SIGINT；复制粘贴用浏览器原生（右键菜单 / 系统粘贴）                                                                                  |
| 文件编辑            | 保存用按钮（`Ctrl+S` 在浏览器里是「保存网页」，不接管）                                                                                         |

## 4 未设置默认快捷键的动作

| 操作                  | 动作 ID                 | 说明                                        |
| --------------------- | ----------------------- | ------------------------------------------- |
| 打开快捷键设置        | `openSettingsShortcuts` | 键位空间太挤，交给用户                      |
| 归档会话              | `archiveSession`        | 功能待接线，先入表占位                      |
| 关闭当前标签          | `closeTab`              | 与 `closePane` 分开，避免和窗口级 `⌘W` 混淆 |
| 聚焦会话搜索          | `focusSessionSearch`    | 搜索框已存在，键位待定                      |
| 切换主题              | `toggleTheme`           | 使用频率低                                  |
| Linux 的 6 个窗格动作 | `focusNextPane` 等      | 与 GNOME / KDE 冲突，默认留空               |

## 5 改造前现状（对照用）

### 5.1 原默认键

改造前 27 个动作在 macOS / Windows / Linux 上**完全相同**，主修饰键是 `Alt`（`src/store/keybindingStore.ts:81`），没有一个 `⌘` 组合。完整新旧对照见 §6。

### 5.2 macOS 上按不出来的一半

`matchesKeybinding` 用 `e.key` 精确比较（`src/store/keybindingStore.ts:575-586`），而 macOS 的 Option 参与字符合成，`keydown` 拿到的已是合成字符：

| 操作         | 原默认值 | macOS 上 `e.key` 实际值 |
| ------------ | -------- | ----------------------- |
| 打开设置     | `Alt+,`  | `≤`                     |
| 打开项目     | `Alt+O`  | `ø`                     |
| 切换侧边栏   | `Alt+B`  | `∫`                     |
| 切换右侧面板 | `Alt+\`  | `«`                     |
| 聚焦输入框   | `Alt+I`  | `ˆ`（dead key）         |
| 新建会话     | `Alt+N`  | `˜`（dead key）         |
| 切换终端     | `Alt+\`` | dead key                |
| 新建终端     | `Alt+T`  | `†`                     |
| 选择模型     | `Alt+M`  | `µ`                     |
| 切换 Agent   | `Alt+.`  | `≥`                     |
| 复制最后回复 | `Alt+C`  | `ç`                     |
| 免确认执行   | `Alt+Y`  | `¥`                     |

同一根因还让 `Shift+符号` 组合永远匹配不上（`Shift+[` 的 `e.key` 是 `{`），所以新方案把匹配依据换成 `e.code`（见 §1）。

### 5.3 未纳入注册表的写死按键

改造前这些行为写死在组件里，设置页看不到、不参与冲突检测。改造后除终端/弹窗内的导航键外，其余进入注册表或命令面板。

| 场景            | 按键                       | 行为                           |
| --------------- | -------------------------- | ------------------------------ |
| 输入框          | `Enter` / `Shift+Enter`    | 换行（不发送）                 |
| 输入框          | `Ctrl+Enter`               | 发送                           |
| 输入框          | `Tab`                      | 被拦截，不做焦点跳转           |
| 输入框          | `↑` / `↓`                  | 召回草稿与已发送历史           |
| 输入框          | `!`                        | 空输入时进入 shell mode        |
| 斜杠 / 提及菜单 | `↑↓←→` `Enter` `Tab` `Esc` | 菜单导航                       |
| 终端            | `Ctrl+C` `Ctrl+D` 等       | 直送 pty                       |
| 终端            | 右键                       | 有选区复制、无选区粘贴         |
| 弹窗            | `Esc` / `Enter`            | 关闭 / 确认                    |
| 命令面板        | `↑` `↓` `Enter` `Esc`      | 选择与关闭                     |
| 会话列表        | `↑` `↓` `Enter` `Esc`      | 导航、重命名确认               |
| 模型选择器      | `Esc`、`Ctrl/Cmd+点击`     | 关闭、多选                     |
| 设置搜索        | `↑` `↓` `Enter`            | 结果导航                       |
| 文件编辑器      | `Ctrl/Cmd+S`               | 保存（硬编码，改造后进注册表） |
| 代码预览        | `Ctrl/Cmd+F`               | 查找（CodeMirror 内置）        |

## 6 旧 → 新对照

| 操作           | 旧（三平台相同） | 新 macOS | 新 Windows             | 新 Linux        |
| -------------- | ---------------- | -------- | ---------------------- | --------------- |
| 命令面板       | `Ctrl+Shift+P`   | `⌘⇧P`    | `Ctrl+Shift+P`         | `Ctrl+Shift+P`  |
| 打开设置       | `Alt+,`          | `⌘,`     | `Ctrl+,`               | `Ctrl+,`        |
| 打开项目       | `Alt+O`          | `⌘O`     | `Ctrl+O`               | `Ctrl+O`        |
| 切换侧边栏     | `Alt+B`          | `⌘B`     | `Ctrl+B`               | `Ctrl+B`        |
| 切换右侧面板   | `Alt+\`          | `⌘⇧B`    | `Ctrl+Shift+B`         | `Ctrl+Shift+B`  |
| 聚焦输入框     | `Alt+I`          | `⌘L`     | `Ctrl+L`               | `Ctrl+L`        |
| 新建会话       | `Alt+N`          | `⌘N`     | `Ctrl+N`               | `Ctrl+N`        |
| 上一个会话     | `Alt+↑`          | `⌘⌥↑`    | `Ctrl+Alt+Up`          | `Ctrl+Alt+Up`   |
| 下一个会话     | `Alt+↓`          | `⌘⌥↓`    | `Ctrl+Alt+Down`        | `Ctrl+Alt+Down` |
| 上一个标签     | `Ctrl+PageUp`    | `⌘⇧[`    | `Ctrl+Shift+[`         | `Ctrl+Shift+[`  |
| 下一个标签     | `Ctrl+PageDown`  | `⌘⇧]`    | `Ctrl+Shift+]`         | `Ctrl+Shift+]`  |
| 切换终端       | `Alt+\``         | `⌘J`     | `Ctrl+J`               | `Ctrl+J`        |
| 新建终端       | `Alt+T`          | `⌘⇧J`    | `Ctrl+Shift+J`         | `Ctrl+Shift+J`  |
| 复制终端选区   | `Ctrl+C`         | `⌘C`     | `Ctrl+Shift+C`         | `Ctrl+Shift+C`  |
| 粘贴到终端     | `Ctrl+V`         | `⌘V`     | `Ctrl+Shift+V`         | `Ctrl+Shift+V`  |
| 选择模型       | `Alt+M`          | `⌘⇧M`    | `Ctrl+Shift+M`         | `Ctrl+Shift+M`  |
| 切换 Agent     | `Alt+.`          | `⌘⇧A`    | `Ctrl+Shift+A`         | `Ctrl+Shift+A`  |
| 发送消息       | `Ctrl+Enter`     | `⌘↵`     | `Ctrl+Enter`           | `Ctrl+Enter`    |
| 取消消息       | `Esc`            | `Esc`    | `Esc`                  | `Esc`           |
| 复制最后回复   | `Alt+C`          | `⌘⇧K`    | `Ctrl+Shift+K`         | `Ctrl+Shift+K`  |
| 免确认执行     | `Alt+Y`          | `⌘⇧Y`    | `Ctrl+Shift+Y`         | `Ctrl+Shift+Y`  |
| 聚焦下一个窗格 | `Alt+→`          | `⌘⌥→`    | `Ctrl+Alt+Right`       | 未设置          |
| 聚焦上一个窗格 | `Alt+←`          | `⌘⌥←`    | `Ctrl+Alt+Left`        | 未设置          |
| 向右分屏       | `Alt+Shift+→`    | `⌘⌥⇧→`   | `Ctrl+Alt+Shift+Right` | 未设置          |
| 向下分屏       | `Alt+Shift+↓`    | `⌘⌥⇧↓`   | `Ctrl+Alt+Shift+Down`  | 未设置          |
| 关闭窗格       | `Alt+Shift+⌫`    | `⌘⌥W`    | `Ctrl+Shift+W`         | 未设置          |
| 窗格全屏切换   | `Alt+↵`          | `⌘⌥F`    | `Ctrl+Shift+F`         | 未设置          |

升级策略：默认值整体切换为新表；用户改过的项保留；设置页提供「恢复旧版 Alt 系默认」一次性预设。

## 7 保留键与冲突检测

| 类别             | 内容                                                                 | 处理                              |
| ---------------- | -------------------------------------------------------------------- | --------------------------------- |
| macOS 系统       | `⌘Q` `⌘W` `⌘M` `⌘H` `⌘Tab` `⌘Space` `⌘1..9` `⌃⌘F` `⌘⌥Esc` `⌘⇧3/4/5`  | 阻止保存                          |
| Windows 系统     | `Alt+Tab` `Alt+F4` `Ctrl+Shift+Esc` `Win+*`                          | 阻止保存                          |
| Linux 窗口管理器 | `Ctrl+Alt+←/→/↑/↓`（工作区）、`Ctrl+Alt+F1..F12`（VT）、`Ctrl+Alt+T` | 阻止保存                          |
| 终端控制字符     | `Ctrl+C` `D` `Z` `\` `S` `Q` `M` `A` `E` `U` `K` `W` `R` `L`         | 终端作用域内警告                  |
| 同 scope 重复    | 两个动作绑同一个键                                                   | 阻止保存                          |
| 跨 scope 重复    | 全局键与终端键相同                                                   | 警告（允许，但提示语义重叠）      |
| AltGr 布局       | `Ctrl+Alt+字母`                                                      | 警告：德语/波兰语布局下会产出字符 |

Web 端不做上述检测——Web 端不注册快捷键，只有命令面板一个键。

改造方案（分阶段、改动文件、测试点）见 `docs/plans/keybindings-platform-leader.md`（按仓库约定，`docs/plans/` 不进版本控制）。
