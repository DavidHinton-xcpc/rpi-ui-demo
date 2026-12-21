# rpi UI 演示

在安装之前，先在浏览器里 1:1 体验 rpi 的三个官方界面。纯静态网页，没有后端，不调用模型，不发送任何数据 —— 所有对话都是按脚本播放的占位内容。入口页、TUI 与 WorkrPi 提供中英切换；rpi Web 使用原版前端自带的中英语言设置。rpi Web 演示密码接受任意非空字符，并在登录页直接写明；TUI 斜杠候选项单击即执行。

**在线地址：** https://davidhinton-xcpc.github.io/rpi-ui-demo/

## 三个界面

| 页面 | 复刻对象 | 版本 | 还原依据 |
| --- | --- | --- | --- |
| [`tui/`](tui/) | 终端 TUI（`packages/rpi-tui`） | v0.24.5-preview | 着色 token 由 `tools/gen-tui-theme.mjs` 从 `pi-rust v1.4.0 crates/rpi-tui/src/theme.rs` 逐项导出（3 套主题 × 123 token）；`brand.rs` 字标、`ui/welcome.rs`、`tool_panel.rs` / `tool_execution.rs` / `bash_execution.rs`、`footer.rs` 两行状态栏、`commands.rs` 32 条内置 + 11 条前端命令、`/hotkeys` 17 条 |
| [`web/`](web/) | rpi Web（`packages/rpi-web/frontend`） | v0.2.5-preview | **原版 React 前端原样构建**（`tools/build-web.mjs`，仅改 API 前缀，未改一行源码），由 `web/demo-sw.js` 的 Service Worker 提供占位 API；设计 token / 布局 / 交互全部是上游真实实现 |
| [`workrpi/`](workrpi/) | WorkrPi 桌面端 + 移动端 | v0.1.71 | 颜色由 `tools/gen-workrpi-theme.mjs` 从 `theme_contract.rs` `build_tokens()` + `theme_design.rs` + `apps/work-desktop/src/theme.rs` 移植（5 主题 × 2 明暗 × 170 token）；几何取自 `layout/mod.rs`（42px rail · 275px 导航 · 720px 阅读列 · inspector = clamp(38% 宽, 320, 剩余−600)）与 `sidebar/`、`composer/`、`transcript/`、`tool_activity/`、`project_files.rs` 的布局与文案 |

桌面和手机布局都做了：rpi Web 按视口自动切换；WorkrPi 在页内一键切换桌面版 / 移动版。

## 能玩什么

- **演示脚本**：每个界面内置 3–4 条场景（排查登录失败、审阅变更、重构、发布说明 …），点「播放」或在输入框里直接打字，会按真实节奏逐步出现：你的消息 → 思考 → 工具调用 / 命令输出 → 最终回复。可随时停止（按钮 / Esc）。
- **斜杠命令**：输入 `/` 弹出命令菜单（`/model` `/thinking` `/tools` `/compact` `/help` `/hotkeys` …），和真实命令表一致。
- **主题**：TUI 三套（dark / light / monochrome），rpi Web 浅 / 深色，WorkrPi 五套（Codex 黑白 / 纸与苔绿 / 海湾蓝 / 石墨紫 / Reddit 橙）× 明暗。
- **其它可点的**：侧栏折叠、会话切换、工具行展开、场景里的失败命令（红色 exit）、模型 / 思考等级选择器（WorkrPi 416px 弹出菜单）、设置弹窗、WorkrPi 的「文件 / 变更」审查面板与 diff、移动端抽屉等。

## 测试

三套交互回归脚本（Playwright + Chrome，也用于截图比对）：

```bash
node tools/verify-tui.mjs      # 43 项：键位、斜杠命令、补全弹窗、点击候选直接执行、面板、主题、播放
node tools/verify-web.mjs      # 50 项：登录、会话点击、文件面板、变更 diff、工具组、模型/思考、设置、移动端、登出
node tools/verify-workrpi.mjs  # 50 项：几何/配色 token、会话切换、播放、检查器、配置菜单、资源目录/设置/目标/协同/终端、移动端
node tools/verify-i18n.mjs     # 6 项：入口页 / TUI / WorkrPi 的中英切换与持久化
```

脚本默认访问本地静态服务（`python3 -m http.server 8766 --directory ~/demo-bench/serve`，其中 `rpi-ui-demo` 指向本仓库）。`tools/gen-*.mjs` 与 `tools/build-web.mjs` 用来从上游源码重新生成 tokens / 前端。

## 运行

直接用任意静态文件服务器托管根目录即可（GitHub Pages / `python3 -m http.server` / `npx serve`）。没有构建步骤，没有依赖。

```
index.html          入口合集（中英切换）
assets/             品牌 logo、lucide 图标字体、共享语言状态
tui/                终端 TUI 复刻（中英切换）
web/                rpi Web（原版前端 + Service Worker 占位 API，响应式：桌面 + 手机）
workrpi/            WorkrPi（桌面 + 移动版 + 中英切换）
tools/              生成脚本 + 三套交互回归脚本
```

## 说明

- 页面里出现的项目名、路径、提交号、用量数字都是示例数据（`demo-api` / `demo-docs` / `sample/*`）。
- 这是独立的演示项目，不属于 rpi 上游仓库；界面版权归 rpi / pi-rust / WorkrPi 各自的作者。

## 性能与加载

- 首次进入 rpi Web 不再强制 reload：Service Worker 接管后直接启动应用，并显示加载进度条。
- TUI / WorkrPi 的脚本播放改为预计算流式片段并按 `requestAnimationFrame` 更新，避免逐帧重复解析整段 markdown 和强制重排。
- 图标字体改为 `font-display: swap`，WorkrPi 预加载 `lucide.woff2`。
- 本地实测：TUI 页面 load 约 37ms，WorkrPi 约 47ms，Web 约 88ms；完整脚本播放分别约 11.0s / 5.2s / 1.8s（演示节奏本身占主要时长）。
