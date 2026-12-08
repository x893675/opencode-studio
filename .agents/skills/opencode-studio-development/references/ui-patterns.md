# UI 组件与交互一致性

本规范基于当前源码，开发时仍需读取对应实现和测试。**保持项目自有外观，不使用系统下拉弹层或默认控件样式。** HTML 语义元素可以作为基础，不等于使用系统 UI；旧代码的不一致项不自动成为新规范。

## 1. 主题、字号与布局

来源：`src/index.css`、`src/styles/glass.css`、`src/store/themeStore.ts`。

- 背景用 `bg-bg-000/100/200/300`，文字按层级用 `text-text-100/200/300/400/500`，边框用 `border-border-200` / `border-border-200/60`；主操作 `accent-main-*`、选择辅助色 `accent-secondary-*`，反馈用 `danger` / `warning` / `success` / `info` token。
- 不新增固定黑白 / hex 颜色、另一套 dark: 调色或硬编码主题 CSS。已有开关白色 thumb 等局部实现保留；新外观必须验证亮 / 暗与 glass 模式。
- 字号写 `text-[length:var(--fs-sm)]` 等，正文 `--fs-base`，说明 `--fs-xs` / `--fs-sm`，标题 `--fs-heading-*`，按钮 `--fs-btn-*`，代码 `--fs-code`。不写另一套固定字号替代用户字体设置。
- 常规按钮 / 菜单项 `rounded-lg`，输入 `rounded-md`，浮层 `rounded-xl`；浮层沿用 `glass border border-border-200/60 shadow-lg`，不要自己叠多层 blur / 不透明底色破坏玻璃设计。
- flex 内容用 `min-w-0`、`min-h-0`，长文本 `truncate` / 合理换行，尾部动作 `shrink-0`。滚动发生在内部容器，避免无意让整个 body 滚动。
- 手机布局读取现有 `useIsMobile` / `useInputCapabilities`，不能只按屏幕宽度推断设备能力。safe area 和键盘沿用 `--app-height`、`--safe-area-inset-*`、`--app-safe-top` 与现有 wrapper，不重复添加 padding。

## 2. 按钮与图标操作

来源：`src/components/ui/Button.tsx`、`IconButton.tsx`、`src/components/Icons.tsx`。

- 文字动作使用 `Button`：`primary` 主操作、`secondary` 次操作、`ghost` 轻量动作、`danger` 删除等危险操作；尺寸 `sm/md/lg` 对应高度 28/32/40，默认 md。
- 异步操作传 `isLoading`，内置 spinner 与禁用，不并行重复提交；状态由调用方管理，失败后保留输入并显示可恢复错误。
- 纯图标使用 `IconButton`，必须传本地化 `aria-label`；默认 `ghost` 和圆角方形，发送 / 停止等主操作才用 `solid` 或 `round`，不要所有按钮都变成实心圆形。
- 项目图标从 `Icons.tsx` 导入，默认 16px、装饰图标 aria-hidden；紧凑工具栏常用 12–14px。新通用图标先在该入口包装，不混用 emoji 或第二个图标库。
- 表单内按钮显式 `type="button"`，真正提交才 `type="submit"`。保持 hover、active 缩放、disabled 与可见 focus；不要用 div 模拟按钮。

## 3. 下拉选择、操作菜单

来源：`src/components/ui/DropdownMenu.tsx`、`MenuItem.tsx`、`src/features/chat/input/InputToolbar.tsx`、`src/features/chat/WebsearchDock.tsx`。

**禁止 `<select>` / `<datalist>`。标准组合：按钮 trigger + `DropdownMenu` + `MenuItem`。**

1. 调用方管理 open 与 value，trigger 使用 ref 和本地化标签，设置 `aria-haspopup`、`aria-expanded`、`aria-controls`；按钮显示当前值和项目 Chevron 图标。
2. `DropdownMenu` 通过 body portal 防 overflow 裁剪，传 `triggerRef`、`isOpen`、`position` / `align`；输入工具栏向上展开，普通表单通常向下。组件首帧定位，无进出场动画，不能为菜单添加延迟弹出效果。
3. 窄 pane 可用 `constrainToRef`，手机需要时用 `mobileFullWidth`；设置明确的 width / maxWidth / maxHeight，不溢出窗口。Dialog 在 z=300，内部菜单需高于它，现有设置菜单常用 `zIndex={400}`；按所在层确定，不盲目把所有菜单设成 9999。
4. 列表项用 `MenuItem` 的 label / description / icon / disabled / selected；单选操作菜单传 `selectionRole="menuitemradio"`，listbox 传 `selectionRole="option"`。选择标记由组件提供 CheckIcon，不自己画第二套选中样式。
5. 外层 role 与 item 匹配：`menu` + menuitemradio 或 `listbox` + option。普通操作的 `MenuItem` 不自动带 menuitem role，如需要应扩展明确语义，而非声称已有支持。
6. **容器不负责完整交互**：`DropdownMenu` 没有内建外部点击、Escape、键盘导航或焦点恢复。调用方必须处理外部点击（同时排除 trigger 和 portal 内容）、上下键 / Home / End、Enter / Space、Escape、Tab 与禁用项跳过，打开时聚焦当前 / 首项，选择后关闭并恢复正确焦点。
7. 输入工具栏的选择通常回到 composer；普通表单回到 trigger。读取 `InputToolbar.tsx` 的 focus 与 key handler，不把所有情况都恢复到 body。
8. `useClickOutside` / `useDropdown` 不能假定自动排除 trigger；只检查菜单 ref 时 trigger 也算外部。按实际 DOM 和 portal 编写 / 复用处理并补测试。
9. 退出延迟期间菜单隐藏且不可点击，直接切换菜单可按已有场景用 `exitDuration={0}`；不要仅靠 opacity 隐藏保留可交互项。

## 4. 带搜索的选择器与命令面板

来源：`src/features/tools/timestamp/TimeZoneSelect.tsx`、`src/features/chat/ModelSelector.tsx`、`src/components/CommandPalette.tsx`。

- 选项多时在 `DropdownMenu` 中增加搜索输入、结果和空态；沿用 TimeZoneSelect 的 combobox / listbox 模式，不拿该时区专用组件当通用 Select。
- 搜索框 `role="combobox"`、`aria-controls`、`aria-expanded`、`aria-activedescendant` 关联稳定 option id；每项 `role="option"` / `aria-selected`，活动项与选中值是不同状态。
- 打开后焦点进入搜索框；上下键更新活动项，Enter 选中，Escape 关闭并回到 trigger，Tab 关闭但不阻止正常移动；活动项滚入可视区，查询变化时重置索引并处理 0 个结果。
- 大结果集限制数量或虚拟化并提示截断，不一次渲染所有项；异步查询防旧结果覆盖和关闭后写入。
- 全局命令调用现有 CommandPalette，不新增另一套原生 prompt；定位与 safe area 沿用已有实现。

## 5. 弹窗、危险确认、全屏层

来源：`src/components/ui/Dialog.tsx` / `.test.tsx`、`ConfirmDialog.tsx`、`ModalShell.tsx`、`src/components/FullscreenViewer.tsx`。

- 常规弹窗使用 `Dialog`，传 `isOpen`、`onClose`、title / ariaLabel 与合理 width；已有 portal、z=300、Tab trap、顶层 Escape、焦点恢复、移动返回关闭、safe area 和从拖拽条开始的下滑关闭。
- 默认结构提供 header / content；确有复杂内部布局才 `rawContent`，必须提供可访问名称、`min-h-0` 与明确滚动区。不要复制遮罩重新实现 focus trap，也不能同时包原生 `<dialog>`。
- 触屏默认不允许背景点击关闭，保留防滚动误触逻辑；桌面只有 pointerdown 与 click 都落在背景才关闭。不能把“任意 onClick 遮罩即关闭”加回去。
- 危险动作使用 `ConfirmDialog`（从该文件直接导入，当前不在 ui barrel 导出），`variant="danger"`、明确后果、取消和确认。`isLoading` 禁用按钮；调用方负责确认逻辑和成功关闭，不能假定组件自动关闭或自动阻止 Escape / backdrop。
- 提交期间是否允许关闭由业务显式控制 `onClose`，失败保留错误上下文；不用 `window.confirm` / `alert` / `prompt`。
- 全屏预览使用 `ModalShell` / 已有 FullscreenViewer；shell 只提供 portal、淡入淡出、Escape 和安全区域，不等于 Dialog 的完整 focus trap。调用方补可访问名称、焦点管理和嵌套关闭规则。

## 6. 文本、搜索、多行与数字输入

来源：`src/features/settings/components/SettingsUI.tsx`、`src/features/tools/shared/ToolControls.tsx`。

- 设置输入使用导出的 `settingsFieldClass`，多行用 `settingsFieldAreaClass`：高 32、透明背景、主题边框、hover / focus-visible accent ring、placeholder 次级文字。
- 工具页沿用 `toolInputClass` / `toolTextareaClass`：主题底色、紧凑尺寸，代码型输入 font-mono；这些是样式常量，不是现成 Input 组件。不要把 feature 依赖随意扩散，确有跨域复用再提取公共原语。
- 输入保持受控 value / onChange，label 对应 id 或 aria-label，错误就地说明并关联 aria-describedby，搜索有清空 / 无结果状态。不能去掉 outline 后没有替代焦点反馈。
- 整数输入参考 / 复用 `NumberField`：文本 input + inputMode=numeric，允许编辑中间空态，blur / Enter 再钳制，方向键微调；不使用系统 type=number spinner，不把空字符串自动提交成 0。
- 当前 NumberField 仅支持非负整数字符，负数 / 小数需要另行扩展和测试，不能直接套用导致吞符号。
- 聊天 composer 复用 `src/features/chat/input/` 的输入逻辑，保留 IME composition、发送 / 换行规则、附件和草稿；不要用通用 textarea 重新做聊天输入。

## 7. 开关、checkbox、单选与分段

来源：`SettingsUI.tsx` 的 Toggle / SegmentedControl，`ToolControls.tsx` 的 Toggle / Segmented。

- 即时生效的设置开关复用 SettingsUI `Toggle`：36×20、16px thumb、accent checked、button role=switch 与 aria-checked，传 enabled / onChange / disabled / ariaLabel。置于 `SettingRow` 时可继承文字标签，避免行与控件双重触发。
- 设置多选一复用 `SegmentedControl`：value / options / onChange，背景滑块、roving tabindex 和方向键；`onChange` 返回 false 表示未接受，不让焦点跳到错误项。
- 工具页紧凑多选一可沿用 `Segmented`（role=radiogroup / radio）；当前实现没有完整方向键导航，新增或扩展使用时要补，不把视觉复用当可访问性自动完成。
- **当前没有公共 Checkbox 组件。** ToolControls 的 Toggle 仍使用原生 checkbox + accent-color，不满足“不使用系统默认外观”的新要求，不能照抄作为新增 checkbox 规范。
- 新 checkbox 若确实需要方框勾选，基于项目按钮和 CheckIcon 自绘，用 role=checkbox、aria-checked / disabled、Space 切换、focus-visible；或隐藏语义 input 并完全自绘视觉，保留焦点与 label 关联。跨页面需要时才抽成公共组件，至少测试鼠标、键盘和禁用。
- 用 switch 表示开 / 关即时生效，用 checkbox 表示勾选，用 radio / segmented 表示互斥；不要为方便复用改错交互语义。

## 8. 滑块与尚未存在的选择控件

来源：`src/features/settings/components/AppearanceSettings.tsx` 的 sliderCls / FontScaleSlider，`NotificationSettings.tsx` 的 VolumeSlider。

- 滑块可保留语义 `<input type="range">`，但必须 `appearance-none`，自绘 WebKit thumb 和 Firefox thumb / track：主题轨道高 6px、圆形 thumb 14px、accent 色和主题边框；旁边显示当前数值并明确 min / max / step 和标签。
- 不允许只改 accent-color 保留系统滑块；抽取通用 Slider 前先比较现有场景，补 keyboard / focus / disabled 和引擎样式，不宣称已有共享 Slider。
- 目前没有通用日期 / 时间 / 颜色选择器。新增需求先查看对应 feature，使用项目输入、菜单、Dialog、主题原语构建一致交互；不直接暴露系统 picker 作为页面控件，不凭空引入整套 UI 库。

## 9. 设置分组、列表、卡片与 Tabs

来源：`SettingsUI.tsx`、`src/features/settings/SettingsDialog.tsx`、`src/components/PanelContainer.tsx`、`src/features/chat/SessionTabsBar.tsx`。

- 设置页以 `SettingsSection` 为分组入口，用间距分隔，不画每组底线或大框套小框；横向 label + 控件用 `SettingRow`，上 label 下控件用 `SettingField`，相关子项用 `SettingsSubgroup`。
- `SettingsSubgroup` 当前渲染的是标题 + space-y 布局，不自动有注释所说的淡背景；以实际 JSX 为准，必要样式通过 className，不能宣称组件自带卡片。
- 保留 data-setting-label / context，支持设置搜索定位。实体列表项（服务器、声音等）可以有自己的边框卡片，不把所有设置行变成 card。
- Tabs 沿用所属页面已有实现：role=tablist / tab / tabpanel、aria-selected、aria-controls / labelledby、active tabindex 和方向键焦点。会话 tab 另有关闭、拖拽、server/session key，不用设置分段器替代。
- 行尾操作阻止误触行级行为，不嵌套 button；列表有 loading / empty / error 与长文本处理。数据表若无现成组件使用语义 table + 主题样式，不引入不一致的默认 data grid。

## 10. 滚动、侧面板与动画

来源：`src/components/ui/ScrollArea.tsx`、`ResizablePanel.tsx`、`AnimatedPresence.tsx`、`SmoothHeight.tsx`、`src/lib/overlayScrollbar.ts`、`src/index.css`。

- 使用 `ScrollArea` 或明确 overflow 容器；原生滚动条全局隐藏，自绘 thumb 由 overlayScrollbar 接管。`custom-scrollbar` / `panel-scrollbar` 是 overflow 兼容类，不是需要再写的系统 scrollbar skin。
- 不添加新的 `::-webkit-scrollbar` 让系统滚动条重新出现，不在同一容器同时注入第二套 scrollbar。textarea 无 overlay thumb 是当前系统限制。
- 右 / 底部可调面板复用 `ResizablePanel`，传 position / isOpen / size / onSizeChange / onClose，遵守最小尺寸、触摸和 viewport 约束，调整时清理 pointer / rAF。它不在 ui barrel，按文件导入。
- 普通显隐用 `AnimatedPresence`，折叠用 `ExpandableSection`，动态内容高度按现有 `SmoothHeight` / hooks；读取实现再确定是否隐藏后仍可 focus，调用方补 inert / aria-hidden 等必要控制。
- 小交互沿用 150–200ms，展开常为 300ms；菜单无过渡保持跟手。避免全局长动画、idle rAF 或把所有节点加 will-change；新增动画考虑 prefers-reduced-motion。
- 消息列表虚拟滚动 / 贴底遵循现有 chat hooks，不通过全局 scrollIntoView 破坏用户主动离底状态。

## 11. 复制、反馈、附件和右键菜单

来源：`CopyButton.tsx`、`ToolControls.tsx` 的 CopyAction、`src/components/ToastContainer.tsx`、`src/store/notificationStore.ts`、`InputToolbar.tsx`、`src/components/FileExplorer.tsx`。

- 图标复制用 `CopyButton`，工具页图标 + 文案用 `CopyAction`；走 `copyTextToClipboard` / `clipboardErrorHandler`，不直接假定 navigator.clipboard 可用。长流式文本传 getter，清理成功反馈 timer。
- 现有 CopyButton 有硬编码英文 title / aria-label；修改相关文案时本地化，不把这点复制进新组件。新交互不得只有 hover 才能发现，触摸 / 键盘也可访问。
- 会话通知复用 notificationStore + ToastContainer 的既有模型与能力，主题反馈、悬停暂停、dismiss、数量上限；普通表单失败就地显示，不为无关提示伪造 session 通知，不用 alert。
- 当前没有公共 Tooltip 组件，旧页面多用 title。简单辅助描述需可见文本 / aria-describedby；新富提示用项目浮层、自有样式，同时支持 hover / focus / Escape，不依赖系统 title 作为唯一说明。
- 上传可见入口用项目 Button / IconButton，后面隐藏 file input 或已有 Tauri 服务；沿用 `src/features/attachment/` 与输入工具栏的附件验证 / 状态。系统文件选择是底层能力例外，不显示默认 file input 按钮。
- 右键操作先阅读对应 FileExplorer / PanelContainer 的菜单处理；自定义页面菜单阻止默认菜单并按项目 portal / MenuItem 视觉实现，处理边缘定位、外部点击、Escape、焦点与触摸入口。终端与文本编辑自身右键行为不要全局禁用。

## 12. 最低交互验收

1. 明 / 暗主题与 glass 模式：背景、边框、选中和禁用可辨识；用户字号变化不溢出。
2. 桌面鼠标与键盘：打开、导航、选中、Escape、Tab、焦点恢复、disabled 不触发、加载不重复提交。
3. 触摸与窄 pane：无 hover-only 关键操作、菜单不裁剪、滚动不误关闭、安全区域 / 虚拟键盘不遮挡。
4. portal / 嵌套：菜单在当前 Dialog 上方，点击 trigger 不被误判外部，父弹窗不抢子菜单 Escape 或焦点。
5. 状态：loading / empty / error / success、查询无结果、异步过期、卸载清理、server/session 切换隔离。
6. Testing Library 优先按 role / name / 状态断言，并覆盖“没有原生 select”等约束；真实布局 / 引擎视觉需要浏览器或平台验收，没做就明确说明。
